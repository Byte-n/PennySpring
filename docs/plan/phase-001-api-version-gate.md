# Phase 001 — 远程数据服务客户端版本门禁

> 状态：已完成｜关联 ADR：ADR-0001｜规格影响：新增 `docs/spec/remote-data-server.md`

## 背景与目标

- 要解决的问题：`data-server-wrapper` 当前只校验 Bearer 令牌，客户端与服务端的接口契约可能不一致；旧客户端调用新服务端或新客户端调用旧服务端时，只能在具体 RPC 上得到 404/500 或错误语义。
- 本期目标：客户端构建时固定并自动在请求头注入版本；服务端在收到版本头时按兼容窗口校验并拒绝不兼容客户端；缺失版本头时保持现有行为。

## 需求边界

### 本期做

- `apiVersion` 直接使用 `versionCode`，每次发布随 `versionCode` 递增。
- `version.json` 新增 `minApiVersion`，由人工维护，表示服务端仍支持的最低客户端 `versionCode`。
- 客户端在 RPC 请求与媒体上传请求中自动携带 `x-pennyspring-version`（`versionName`）与 `x-pennyspring-api-version`（`versionCode`）。
- 服务端仅当请求存在 `x-pennyspring-api-version` 时校验：
  - 合法整数且位于 `[minApiVersion, versionCode]`：放行。
  - 低于 `minApiVersion`：返回 426，提示客户端过旧。
  - 高于服务端 `versionCode`：返回 426，提示服务端过旧。
  - 存在但非法：返回 400。
- 版本校验覆盖通用 RPC 与 `POST /api/media/upload`。
- `GET /api/media/:fileName` 豁免版本校验，保留现有 Bearer 校验。
- `scripts/android/version.js` 在写入新版本时保留 `minApiVersion`。
- 同步更新 wrapper / api README、新增规格与 ADR。

### 本期不做

- 不要求 `versionName` 与服务端完全相等；`versionName` 只作为诊断信息上报。
- 不拒绝缺少版本头的请求：缺少时保持当前放行行为，本期不提供强制开关。
- 不对 `GET /api/media/:fileName` 做版本校验。
- 不新增 `/api/meta`、`/api/health` 或服务端版本发现端点。
- 不新增客户端全局升级弹窗；错误通过现有连接/账本错误展示路径呈现。
- 不对局域网传输、备份包、AI 提供商协议做版本门禁。
- 不提供 `minApiVersion` 的运行期环境变量覆盖；调整需修改 `version.json` 并重新构建服务端。
- 不处理 iOS `MARKETING_VERSION` 与 `version.json` 的历史不一致。

## 架构决策

- 模块与依赖：`@pennyspring/api/contract` 作为 HTTP 契约常量的唯一来源；客户端 `remote.ts` 与媒体上传引用它；`data-server-wrapper` 新增对 `@pennyspring/api` 的 workspace 依赖并只引用 `contract` 子路径。
- 外部系统职责划分：Metro/esbuild 负责在打包时内联 `version.json`；Gradle 继续负责原生 `versionName/versionCode`；服务端中间件只负责比较版本，不修改业务数据。
- 抽象与层次：只新增一个 `validateClientVersion` 纯函数与若干常量；不新增接口、策略或配置注册表。

### D1 `apiVersion` 复用 `versionCode`

- 决策：请求头 `x-pennyspring-api-version` 的值等于 `version.json` 的 `versionCode`。
- 取舍：零额外状态、与发布自动同步；代价是任何 App 发布都会推进客户端版本，旧服务端会拒绝新客户端。
- 适用边界：用户已确认按 `versionCode` 递增；旧客户端只要不低于 `minApiVersion` 仍可使用。

### D2 `minApiVersion` 存于 `version.json`

- 决策：`version.json` 增加 `minApiVersion`，必须为 `1 <= minApiVersion <= versionCode` 的整数，人工维护。
- 取舍：单一事实源、构建期内联；调整需要重新构建服务端。
- 适用边界：仅由发布者手动抬高；长期保留旧版本时保持不变。

### D3 有版本头才校验

- 决策：版本中间件在缺少 `x-pennyspring-api-version` 时直接放行；存在时按 D4 判定。
- 取舍：已安装的旧客户端不会因服务端升级立即失效；代价是旧客户端可绕过门禁。
- 适用边界：本期保持该行为，不提供强制开关。

### D4 媒体读取豁免

- 决策：`GET /api/media/*` 只保留 Bearer 校验。
- 取舍：旧客户端图片不会因版本不兼容而全部裂开；代价是媒体读取不受契约版本保护。
- 适用边界：图片为内容寻址的不可变资源；上传仍受版本门禁。

### D5 构建时内联版本

- 决策：`packages/api/src/contract.ts` 直接 `import` 仓库根 `version.json`；Metro 与 esbuild 在打包时内联，不在运行时读取环境变量或原生模块。
- 取舍：与 Gradle 同源、无运行期平台分支；代价是 `@pennyspring/api` 依赖私有 monorepo 根文件。
- 适用边界：当前所有包均为 private；若未来拆包发布再改为代码生成。

### D6 错误契约

- 决策：版本拒绝返回 HTTP 426，JSON 为 `{ error, code: 'api_version_unsupported', apiVersion, minApiVersion, serverVersion }`；非法头返回 400，`code: 'api_version_invalid'`。
- 取舍：客户端可识别并展示明确中文提示；不引入新的错误类型层级。
- 适用边界：仅版本中间件使用这些错误码。

## 数据模型

### `version.json`

| 字段            | 类型    | 约束与说明                                                                          |
| --------------- | ------- | ----------------------------------------------------------------------------------- |
| `versionCode`   | integer | 正整数；按 `major*10000+minor*100+patch` 公式生成；同时作为 `apiVersion`            |
| `versionName`   | string  | `major.minor.patch`；不得包含数字 4                                                 |
| `minApiVersion` | integer | `1 <= minApiVersion <= versionCode`；人工维护；服务端接受的最低客户端 `versionCode` |

- 归属模块：仓库根发布配置；Gradle、`scripts/android/version.js`、客户端契约、服务端共同读取。
- 约束与索引：无索引；`version.js set` 必须保留 `minApiVersion` 并校验其范围。
- 生命周期与删除：随仓库长期存在；删除 `minApiVersion` 视为发布配置错误。

### 与外部系统/框架的职责划分

| 数据或能力     | 归属                      | 本期是否使用 | 说明                |
| -------------- | ------------------------- | ------------ | ------------------- |
| 原生版本号     | Gradle / `version.json`   | 是           | 不改变现有构建方式  |
| HTTP 版本头    | 客户端契约 + 服务端中间件 | 是           | 新增协议字段        |
| 数据库迁移版本 | `@pennyspring/data`       | 否           | 与 API 契约版本无关 |

## 数据流

```text
version.json（构建期内联）
  ├─ 客户端 contract 常量 → remote.ts / 媒体上传 headers → 服务端
  └─ 服务端 contract 常量 → version 中间件比较
       ├─ 缺失头 → 放行
       ├─ [min, current] → 放行
       ├─ 越界 → 426 + 错误体
       └─ 非法 → 400
GET /api/media/* → 仅 Bearer 校验
```

## 关键实现路径

- 客户端：
  - `packages/api/src/contract.ts`：导入 `version.json`，导出 `RELEASE_VERSION`、`API_VERSION`、`MIN_API_VERSION`、header 名、错误码、`buildVersionHeaders()`。
  - `packages/api/src/remote.ts` 的 `call()`：headers 合并 `buildVersionHeaders()`。
  - `src/media/http.ts` 的 `uploadMedia()`：上传 headers 合并 `buildVersionHeaders()`；`resolveMediaSource` 不变。
  - `src/constants/app.ts`：`APP_VERSION` 改为契约常量，消除手写漂移。
- 服务端：
  - `packages/data-server-wrapper/src/version.ts`：`validateClientVersion(headerValue)` 返回放行或 `{ status, body }`；比较使用 `Number.isSafeInteger`。
  - `packages/data-server-wrapper/src/server.ts`：在令牌中间件之后注册版本中间件；跳过 `GET` 且路径以 `/api/media/` 开头的请求；其余 `/api/*` 读到版本头才校验。
  - `packages/data-server-wrapper/package.json`：新增 `@pennyspring/api` 依赖。
- 发布脚本：
  - `scripts/android/version.js`：读取并校验 `minApiVersion`；`writeVersionState` 基于现有 JSON 展开，保留 `minApiVersion` 等字段。
- 失败边界：版本拒绝发生在业务函数调用之前，不触达数据库；媒体读取路径不受版本中间件影响。

## 规格与决策影响

| 类型     | 内容                                            | 落点                                | 处理时机   |
| -------- | ----------------------------------------------- | ----------------------------------- | ---------- |
| 规格变更 | 远程数据服务版本头、兼容窗口、软校验与媒体豁免  | `docs/spec/remote-data-server.md`   | 收尾提交   |
| 新 ADR   | 远程数据服务使用 `versionCode` 做客户端版本门禁 | `docs/adr/0001-api-version-gate.md` | 收尾提交   |
| 局部决策 | `versionName` 仅诊断；缺头永久放行              | 计划 D3                             | 仅本期有效 |

## 任务

| ID  | 实施内容                                                                | 验证要求                                                                                                                    | 依赖  |
| --- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----- |
| T1  | 版本源与契约常量：`version.json`、`version.js`、`contract.ts`、`app.ts` | `yarn workspace @pennyspring/api typecheck`；根 `__tests__/androidVersion.test.js`；新增契约常量测试                        | 无    |
| T2  | 客户端自动注入：`remote.ts`、`media/http.ts`                            | `__tests__/remoteApiVersion.test.ts` 断言两个头；媒体上传头断言；根 `yarn test` 相关用例                                    | T1    |
| T3  | 服务端软校验：`version.ts`、`server.ts`、wrapper 依赖                   | 新增 `__tests__/dataServerWrapperVersion.test.ts`：缺失头放行、范围内放行、过低/过高 426、非法 400、媒体 GET 豁免、上传受控 | T1    |
| T4  | 文档与收口：README、spec、ADR、计划索引、账本                           | `yarn format:check:prettier`；文档一致性检查                                                                                | T1-T3 |

## 涉及位置

| 位置                                                                   | 改动                                     |
| ---------------------------------------------------------------------- | ---------------------------------------- |
| `version.json`                                                         | 增加 `minApiVersion`                     |
| `scripts/android/version.js`                                           | 校验并保留 `minApiVersion`               |
| `packages/api/src/contract.ts`                                         | 版本常量、header 名、错误码、header 构造 |
| `packages/api/src/remote.ts`                                           | 请求头注入                               |
| `src/media/http.ts`                                                    | 上传请求头注入                           |
| `src/constants/app.ts`                                                 | 版本改为构建期内联                       |
| `packages/data-server-wrapper/src/version.ts`                          | 版本比较与错误契约                       |
| `packages/data-server-wrapper/src/server.ts`                           | 版本中间件与媒体 GET 豁免                |
| `packages/data-server-wrapper/package.json`                            | 增加 `@pennyspring/api` 依赖             |
| `__tests__/androidVersion.test.js`                                     | `minApiVersion` 校验                     |
| `__tests__/remoteApiVersion.test.ts`                                   | 客户端头注入                             |
| `__tests__/dataServerWrapperVersion.test.ts`                           | 服务端门禁                               |
| `docs/spec/remote-data-server.md`、`docs/adr/0001-api-version-gate.md` | 规格与 ADR                               |

## 简单性检查

- 新增抽象/层次：仅 `validateClientVersion` 纯函数；没有接口、工厂、策略或注册表。去掉它会让比较与响应构造散落在中间件中。
- 仅转发包装、单实现抽象、单次使用类型、空扩展点：无。

## 验收标准

- 客户端 RPC 与媒体上传请求自动携带两个版本头。
- 服务端在版本头存在且越界时拒绝，缺失时保持放行。
- 媒体 GET 不受版本校验影响，RPC 与上传受控。
- `minApiVersion` 在发布脚本改写 `version.json` 后仍然保留。
- `yarn lint`、`yarn typecheck`、`yarn test`、`yarn format:check` 全部通过。

## 风险与开放项

- 每次发布推进 `apiVersion`，新客户端会被旧服务端拒绝；这是用户已确认的行为，需要在 README 中提示服务端随客户端升级。
- 旧客户端不发送版本头，仍可绕过门禁；本期接受该边界。
- iOS 原生 `MARKETING_VERSION` 仍为 1.0，与 `version.json` 不一致；不属于本期范围。

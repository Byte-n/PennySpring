# Phase 001 执行账本

- 计划：`docs/plan/phase-001-api-version-gate.md`
- 总体状态：已完成
- Worktree：`/Users/xzl/Desktop/PennySpring/.worktrees/api-version-gate`
- 分支：`worktrees/api-version-gate`
- 基线提交：`aaf07e704dd670ecf6b28340a317a3352a5915ad`
- 当前 HEAD：本账本所在的收尾提交
- 最终 HEAD：本账本所在的收尾提交
- 工作区：干净
- 当前任务：无
- 最近更新：2026-12-04 17:35 +0800

## 任务

| ID  | 任务             | 状态   | 实现结果                                                                                                        | 验证结果                                                                         |
| --- | ---------------- | ------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| T1  | 版本源与契约常量 | 已完成 | `version.json` 增加 `minApiVersion`；发布脚本读取/校验/保留；契约常量与版本头构造；`APP_VERSION` 改为构建期内联 | `androidVersion.test.js`、`androidVersionWrite.test.js` 通过；api typecheck 通过 |
| T2  | 客户端自动注入   | 已完成 | RPC 与媒体上传请求头合并版本头；媒体读取路径不变                                                                | 头注入测试通过；media 全量通过                                                   |
| T3  | 服务端软校验     | 已完成 | 版本校验纯函数与中间件；鉴权后校验；精确媒体读取路径豁免；越界 426、非法 400                                    | 12 个门禁用例通过；wrapper typecheck/build 通过                                  |
| T4  | 文档与收口       | 已完成 | 规格、ADR、README、索引、计划与账本更新                                                                         | Prettier/Swift 格式检查通过；Kotlin 为基线既有失败                               |

## 决策去向

| 决策                                  | 类型 | 落点                                | 状态   |
| ------------------------------------- | ---- | ----------------------------------- | ------ |
| apiVersion 复用 versionCode           | ADR  | `docs/adr/0001-api-version-gate.md` | 已采纳 |
| minApiVersion 人工维护于 version.json | ADR  | `docs/adr/0001-api-version-gate.md` | 已采纳 |
| 有版本头才校验、缺失放行              | spec | `docs/spec/remote-data-server.md`   | 已采纳 |
| 媒体 GET 豁免                         | spec | `docs/spec/remote-data-server.md`   | 已采纳 |

## 当前断点

- 已完成到：全部任务完成，代码审查意见已处理（保留 minApiVersion 的回归测试、恢复上传头精确断言、媒体读取路径改为精确匹配）。
- 已收口：计划 `7e8ff5b8`、实施 `128b939f`、收尾提交（本提交）。
- 未提交文件：无
- 阻塞事项：无

## 总体验收

- [x] `yarn lint` 通过
- [x] `yarn typecheck` 通过（根、api、data-server-wrapper）
- [x] `yarn test` 通过：231 suites / 2156 tests（Node 22.23.2）
- [ ] `yarn format:check`：Prettier 与 Swift 通过；Kotlin 因基线既有 `ShareBookPickerService.kt` 违规失败，主工作区可复现，本次未修改该文件
- [x] 规格已与代码同步
- [x] ADR 索引已更新
- [x] 计划索引已更新
- [x] 决策去向已登记
- [x] README 已同步
- [x] 收口已压缩为计划、实施、收尾三个提交

### 验证证据

- `yarn lint`：通过，5.71s。
- `yarn typecheck`：通过，6.96s。
- `yarn workspace @pennyspring/api typecheck`：通过。
- `yarn workspace @pennyspring/data-server-wrapper typecheck`：通过。
- `yarn workspace @pennyspring/data-server-wrapper build`：通过，产物 154.7kb，版本常量已内联。
- `PATH=<node22> yarn test`：231 suites / 2156 tests 全部通过。
- `yarn format:check:prettier`：通过。
- `yarn format:check:swift`：通过。
- `yarn format:check:kotlin`：失败于 `ShareBookPickerService.kt` 既有 ktlint 违规；主工作区同一任务同样失败。

## 遗留限制

- 旧客户端不发送版本头时仍可绕过门禁，这是本期明确的兼容边界。
- 每次发布推进 apiVersion，新客户端要求数据服务不旧于该版本；服务端需随客户端升级。
- worktree 默认 Node 24 下 `better-sqlite3` 11 原生绑定崩溃，全量测试改用仓库 CI 使用的 Node 22 运行。
- 基线既有的 Kotlin ktlint 违规与两个文件的 Prettier 漂移不属于本期范围；Prettier 漂移已为通过格式门禁而修正，Kotlin 违规保留并在主工作区复现。

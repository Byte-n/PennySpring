# Phase 002 — 记录查询与分析页

> 状态：已完成｜关联 ADR：ADR-0002｜规格影响：`docs/spec/record-query.md`

## 背景与目标

- 要解决的问题：首页明细与图表分别绑定「当前月」和「近 6 个月」，无法按类型、标签、资产、金额、关键词跨时间查询；数据层查询只支持账本 + 时间区间，没有分页与统计聚合。
- 本期目标：从明细页新增入口进入独立的「查询」页，支持任意时间范围与多维筛选，列表分页查看，按支出 / 收入 / 转账三个口径展示 ECharts 占比与趋势，并可从图例下钻回列表。
- 设计输入：`tmp-record-query-design/index.html`（已复制到本 worktree，git 忽略）。其中已确认：标签按命中即计入、转账增加转出 / 转入切换、旧版服务端不做兼容。

## 需求边界

### 本期做

- 明细页筛选条右侧新增「更多筛选」入口，带入当前月份跳转到查询页；入口保持为 ScrollView 的同一个子节点，不改变吸顶索引基数。
- 查询页筛选：时间预设（本月 / 上月 / 近 3 月 / 今年）与自定义区间、分类多选、叶子类型多选、标签多选、资产多选、金额区间、备注 / 类型 / 资产关键词；已生效条件 chips 可单独移除；重置。
- 结果概览：支出、收入、结余、笔数；存在转账时单列「另有转账 N 笔 · 金额 · 不计入收支」。
- 列表：按日分组，复用现有记录行与详情面板；固定按记录时间倒序、同时间按 id 倒序；每页 50 条，加载更多；下拉刷新。
- 分析：视图切换「列表 / 占比 / 趋势」；占比为 ECharts 环形图 + 图例排行，维度可切类型 / 标签 / 资产；趋势为 ECharts 柱状图，粒度可切日 / 周 / 月。
- 口径：支出 / 收入 / 转账分开统计；转账只在自己的口径内统计，金额按转账本金计，不计入收入、支出与结余。
- 转账资产方向：资产维度在转账口径下提供「转出 / 转入」切换；仅影响资产占比与下钻条件，不影响总额与趋势。
- 标签口径：一笔多标签在每个标签下各计一次，脚注说明占比合计可能超过 100%。
- 图例下钻：点击类型 / 标签 / 转出资产 / 转入资产图例，把对应条件写回筛选并切回列表。
- 数据层：新增 `record.getQuery`（过滤 + 分页）与 `record.getStats`（按筛选结果聚合）；旧方法与旧表结构不动；本地与网络账本共用。
- 网络账本：走现有通用 `/api/:group/:method` 派发，不新增路由；旧服务端缺少方法时按请求失败处理。
- 规格与测试：新增记录查询规格；补充数据层真实 SQLite 测试、路由可达测试与页面/纯函数测试。

### 本期不做

- 旧服务端兼容：不检测方法是否存在、不提供旧查询回退、不做客户端兜底聚合；新方法缺失或请求失败直接提示服务端版本过低，走异常处理路径。
- 筛选态持久化、保存视图、跨会话恢复：筛选只存在页面内，退出即丢。
- 自定义排序、金额排序、排序方向选择：固定时间倒序 + id 倒序。
- 父类型聚合筛选：类型选项只列叶子类型，不提供「选父类型自动包含子类型」。
- 关键词搜索标签名、图片、报销状态、金额文本：关键词只匹配备注、类型名、转出资产名、转入资产名。
- 转账方向切换用于总额、结余、趋势：方向只影响转账资产占比与下钻条件。
- 多账本、跨账本、跨服务器聚合：只查当前账本。
- Schema 变更、数据库迁移、索引变更：本期没有新的持久化结构。
- 修改首页图表的统计口径、首页明细的时间窗口或筛选逻辑：除入口按钮与可选的行展示模式外不改动。
- 导出、批量编辑 / 删除、报表订阅、AI 分析。

## 架构决策

- 模块与依赖：`packages/data` 提供查询与统计能力；`packages/data-server-wrapper` 继续用通用方法派发暴露；`src/stores/bookStore` 的 `globalApi` 按账本选择本地或远程 API；查询页只消费 `Api`，不直接依赖 SQLite 或 HTTP。
- 外部系统职责划分：本地账本走 `data-rn` 的 SQLite；网络账本走 `@pennyspring/api` 远程 Proxy，`POST /api/record/:method`，body 为参数数组；ECharts 只负责渲染，聚合在数据层完成；`ahooks` 负责请求生命周期。
- 抽象与层次：不新增仓储、查询构建器、统计策略或图表 Provider；查询与统计集中在新的 `record-query-service`，只保留一个私有的查询条件构造函数，供计数、ID 分页、明细行与统计共用。

### D1 新方法，旧方法不动

- 决策：新增 `getRecordQuery` 与 `getRecordStats`，不修改 `getRecordListByBook` / `getRecordsByBook` 的签名与返回形状。
- 取舍：新增一组类型与测试；避免牵动首页明细、图表与网络协议。
- 适用边界：查询页；首页继续使用旧方法。

### D2 统计在数据层服务内聚合并返回聚合结果

- 决策：`getRecordStats` 用同一套过滤条件取出筛选结果，在 service 内用 JS 按类型 / 标签 / 资产 / 时间桶聚合；不使用 SQL `sum` 或数据库日期函数，不返回全量记录给客户端。
- 取舍：服务端多做一次查询与内存聚合；避免首次引入 SQL 聚合表达式、跨库日期函数与网络传输大列表。
- 适用边界：查询页的概览、占比与趋势；列表仍走分页查询。

### D3 三种口径独立，转账单独统计

- 决策：支出、收入、转账分别返回 `total`、`count`、维度与趋势；转账不计入支出 / 收入 / 结余。转账统计金额使用本金 `amount`，不使用只表示手续费的 `finalAmount`。
- 取舍：图表需要口径切换；避免把账户搬运算成消费，也避免把手续费当转账金额。
- 适用边界：概览、占比、趋势全部按口径分桶；查询列表与金额筛选仍沿用 `finalAmount`，作为已知边界在 spec 开放问题记录。

### D4 转账资产支持转出 / 转入

- 决策：资产维度同时返回转出与转入两组统计；查询页在转账口径 + 资产维度显示方向切换。图例下钻时，转出写 `assetIds`，转入写 `intoAssetIds`，并同时把分类锁定为当前口径。
- 取舍：筛选模型增加 `intoAssetIds`，筛选浮层仍只编辑转出资产；转入条件通过图例下钻产生并作为可移除的条件 chip 展示；下钻后列表与图表结果集保持同口径。
- 适用边界：仅转账口径的资产占比与下钻；总额、结余、趋势不受方向影响。

### D5 标签命中即计入

- 决策：一笔多标签在每个命中标签下分别累计金额与笔数；无标签记录归入 `untagged`（未打标签）。
- 取舍：标签占比合计可能大于 100%；脚注说明。与首页图表现有「只取一个标签」的口径不同，仅查询页使用本口径。
- 适用边界：查询页标签维度；不修改首页图表。

### D6 旧版服务端不兼容

- 决策：查询页依赖新版 `record.getQuery` / `record.getStats`；远程账本请求失败时展示错误与升级提示，不回退旧接口，不做客户端聚合兜底。
- 取舍：自建服务端必须升级；实现路径最短，口径只有一套。
- 适用边界：网络账本；本地账本不涉及版本问题。

### D7 列表分页与标签过滤

- 决策：先用过滤条件查询总数与当前页记录 ID（时间倒序、id 倒序、limit/offset），再按 ID 拉取带类型 / 资产 / 标签的明细行并在 JS 内按记录去重标签；标签过滤用 `tagWithRecord` 子查询，避免 join 重复影响分页。
- 取舍：两次查询；保证分页稳定与标签不重复。
- 适用边界：`getRecordQuery`；统计查询独立，不受分页影响。

### D8 时间桶按客户端时区

- 决策：`getRecordStats` 接收 `timeZoneOffsetMinutes`（客户端 `Date#getTimezoneOffset()`），服务端用偏移后的日期计算日 / 周 / 月键；周从周一开始。
- 取舍：避免网络账本服务端时区与设备不一致；DST 切换跨越区间时按单次请求的固定偏移计算。
- 适用边界：趋势桶；筛选的时间范围仍用毫秒绝对时间。

### D9 筛选语义

- 决策：空分类 / 空类型 / 空标签 / 空资产表示不限；分类选中全部三项时归一为不限；类型只列叶子类型；金额比较使用 `finalAmount`（分）；关键词去首尾空格后 `LIKE '%keyword%'` 匹配备注、类型名、转出资产名、转入资产名；时间范围半开区间 `[startTime, endTime)`。
- 取舍：实现简单、可预期；关键词中的 `%` / `_` 按 SQLite LIKE 通配符处理，不做转义。
- 适用边界：查询页所有筛选与统计。

### D10 UI 复用与新增边界

- 决策：复用 `DayGroupCard`、`RecordDetailPanel`、`Popup.FloatingPanel`、`Tag`、`Segmented`、`CalendarPickerRange`、`Input`、`EChartView`、`categoryPalette`；新增查询页专属的概览卡、图例、环形图、趋势图与筛选面板。`useMeasuredWidth` 移到 `src/component/` 供首页图表与新图表共用；`RecordRow` 增加可选 `metaMode?: 'time' | 'asset'`（默认 `time`），查询页用 `asset`。
- 取舍：改动一个共享行组件的展示模式与一个测量 hook 的路径，换取一致的视觉与实现；不修改 `packages/pennyspring-ui`。
- 适用边界：查询页；首页不传新 props，行为不变。

### D11 请求、并发与失败边界

- 决策：统计与列表分别用 `useRequest` 管理；应用筛选时重置分页到第 1 页并刷新统计；加载更多只在无请求进行中时追加；账本切换、记录版本变化时重置并刷新；筛选浮层的「查看 N 条」用 `getQuery(limit=1)` 做防抖预览，确认前不改变已应用条件。
- 取舍：多一次预览请求；避免在浮层内频繁触发统计。
- 适用边界：查询页数据层；失败统一落在 `LoadErrorEmpty`，远程账本附加版本提示。

## 数据模型

### 无持久化结构变更

本期不新增 / 修改表、字段、索引、本地 store 或文件。查询与统计类型只在内存与 API 参数中流转，不落盘。

### 查询与统计的瞬时类型

| 类型                  | 字段                                                                                                                                                                                                                                                                                                 | 约束与说明                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `RecordQueryFilter`   | `startTime: number`、`endTime: number`、`categories?: readonly RecordTypeCategoryValue[]`、`typeIds?: readonly number[]`、`tagIds?: readonly number[]`、`assetIds?: readonly number[]`、`intoAssetIds?: readonly number[]`、`minFinalAmount?: number`、`maxFinalAmount?: number`、`keyword?: string` | 时间毫秒、半开区间；金额为分；空数组等价于未传；`endTime > startTime`           |
| `RecordQueryPage`     | `limit: number`、`offset: number`                                                                                                                                                                                                                                                                    | `limit` 1–100，默认 50；`offset >= 0`，默认 0                                   |
| `RecordQueryRow`      | `record: { id: number }`、`recordTime`、`finalAmount`、`category`、`typeId`、`typeName`、`iconValue`、`assetId`、`assetName`、`intoAssetId`、`intoAssetName`、`tags: { id; name }[]`                                                                                                                 | 结构兼容现有 `RecordListRow`，供列表与统计共用；标签按记录去重                  |
| `RecordQueryResult`   | `rows: RecordQueryRow[]`、`total: number`                                                                                                                                                                                                                                                            | `total` 为过滤后的记录数，不受分页影响                                          |
| `RecordStatsInput`    | `filter: RecordQueryFilter`、`timeZoneOffsetMinutes: number`                                                                                                                                                                                                                                         | 偏移来自客户端；用于日 / 周 / 月桶                                              |
| `RecordDimensionStat` | `key: string`、`name: string`、`amount: number`、`count: number`                                                                                                                                                                                                                                     | `key` 为类型 id / 标签 id / 资产 id / 虚拟键；金额为分；按金额降序              |
| `RecordAssetStats`    | `out: RecordDimensionStat[]`、`in: RecordDimensionStat[]`                                                                                                                                                                                                                                            | 未关联资产的 `assetId/intoAssetId=0` 归入 `unassigned`，名称「未关联资产」      |
| `RecordTrendBucket`   | `key: string`、`amount: number`、`count: number`                                                                                                                                                                                                                                                     | 日键 `YYYY-MM-DD`、周键为周一 `YYYY-MM-DD`、月键 `YYYY-MM`；按 key 升序         |
| `RecordScopeStats`    | `total: number`、`count: number`、`types: RecordDimensionStat[]`、`tags: RecordDimensionStat[]`、`assets: RecordAssetStats`、`trend: { day; week; month }`                                                                                                                                           | 标签命中即计入；无标签归 `untagged`；趋势按 scope 独立；转账金额取本金 `amount` |
| `RecordStatsResult`   | `expense: RecordScopeStats`、`income: RecordScopeStats`、`transfer: RecordScopeStats`                                                                                                                                                                                                                | 三种口径互不混算；空结果为 0 与空数组                                           |

- 归属模块：`packages/data/src/services/types.ts` 定义；`record-query-service.ts` 消费；`api-factory.ts` 透传；查询页只读。
- 约束与索引：无新增索引；查询沿用 `tb_record.booksId + recordTime` 现有数据。
- 生命周期与删除：请求级临时对象，不持久化；无删除语义。

### 与外部系统/框架的职责划分

| 数据或能力                    | 归属                                     | 本期是否使用 | 说明                                                   |
| ----------------------------- | ---------------------------------------- | ------------ | ------------------------------------------------------ |
| 记录 / 类型 / 标签 / 资产数据 | 账本所在服务（本地 SQLite 或网络服务器） | 是           | 查询与统计全部在服务内完成；客户端不传全量记录         |
| 网络方法派发                  | `data-server-wrapper` 通用路由           | 是           | `record` 已在 `KNOWN_GROUPS`；新增方法无需改服务端路由 |
| 统计聚合                      | `packages/data` service                  | 是           | JS 聚合，不使用 SQL 聚合函数与数据库日期函数           |
| 图表渲染                      | `EChartView` + ECharts                   | 是           | 已注册 `PieChart`；option 在查询页构建；不新增依赖     |
| 请求生命周期                  | `ahooks`                                 | 是           | 统计与列表分开请求；预览计数防抖                       |

## 数据流

```text
明细页「更多筛选」（带 initialMonth）
  → RecordQueryScreen（applied / pending 筛选态）
  → useRecordQuery
      → record.getQuery(booksId, filter, { limit, offset })
          → 本地：data-rn / SQLite
          → 网络：POST /api/record/getQuery  body=[booksId, filter, page]
      → record.getStats(booksId, { filter, timeZoneOffsetMinutes })
          → 本地：data-rn / SQLite + service 聚合
          → 网络：POST /api/record/getStats  body=[booksId, { filter, timeZoneOffsetMinutes }]
  → 概览卡 / 按日列表 / ECharts 环形图 / ECharts 趋势图
  → 图例下钻：写回 typeIds / tagIds / assetIds / intoAssetIds → 重置分页 → 重新请求
```

- 关键调用链：`DetailTabScreen` → `navigation.navigate(RecordQuery, { initialMonth })` → `RecordQueryScreen` → `useGlobalApi()` → `record.getQuery/getStats` → `api-factory` → service；网络账本由 `createRemoteApi` 按参数数组发 POST。
- 参数流向：筛选条件由页面状态构造为 `RecordQueryFilter`；金额在客户端由元转分；统计额外带 `getTimezoneOffset()`；服务端返回聚合后的 `RecordStatsResult`，不返回全量明细。
- 并发与失败边界：页面同时发起统计与列表第一页；应用筛选、切换账本或记录版本变化时取消/忽略旧结果（`refreshDeps`）并重置分页；加载更多只追加下一页；远程方法缺失或请求失败进入错误态并提示升级服务端；本地错误进入通用重试态。
- 远程序列化：`undefined` 参数在远程调用中会变成 `null`，service 在边界把 `null` 按未传处理；筛选对象中的可选字段由 `JSON.stringify` 自动省略。

## 规格与决策影响

| 类型     | 内容                                                                                                                                                                   | 落点                                                        | 处理时机 |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------- |
| 规格变更 | 新增记录查询与分析的当前行为：入口、筛选语义、三口径、标签命中即计入、转账转出/转入、分页与错误行为                                                                    | `docs/spec/record-query.md`（新建）                         | 收尾提交 |
| 新 ADR   | 查询与统计在数据层聚合、旧版服务端不兼容                                                                                                                               | `docs/adr/0002-record-query-data-layer-no-legacy-compat.md` | 收尾提交 |
| 局部决策 | 标签命中即计入、转账统计按本金、下钻锁定口径、趋势最多展示最近 12 桶、重置恢复近 3 月、时区偏移由客户端传入、50 条/页、类型只列叶子、关键词 LIKE、半开时间区间、不迁移 | 本计划                                                      | 本期有效 |

## 任务

| ID  | 实施内容                                                                                                                                                                                                                                                                                                   | 验证要求                                                                                                                                          | 依赖 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| T1  | 在 `packages/data` 新增 `RecordQueryFilter` / `RecordQueryPage` / `RecordQueryRow` / `RecordQueryResult` 类型，并在 `services/record-query-service.ts` 实现 `getRecordQuery`：条件构造、计数、ID 分页、明细行与标签去重；补真实 SQLite 测试（时间、分类/类型/标签/资产/金额/关键词、分页、标签过滤、转账） | `yarn workspace @pennyspring/data typecheck`；`yarn jest --watchman=false packages/data/__tests__/record-query-service.test.ts`                   | 无   |
| T2  | 在 `services/record-query-service.ts` 新增 `getRecordStats`：按筛选结果聚合三种口径的总额/笔数、类型/标签/转出/转入资产分布、日/周/月趋势；处理 `timeZoneOffsetMinutes`、标签命中即计入、未打标签与未关联资产；补统计测试                                                                                  | 同上，新增 `record-query-stats.test.ts`；断言转账不计入收支、标签多计、转出/转入、周一周界、时区偏移                                              | T1   |
| T3  | `api-factory.ts` 增加 `record.getQuery` / `record.getStats` 包装；`services/index.ts` 导出类型与函数；在 `data-server-wrapper` 路由测试中证明两个方法可达，旧方法不变                                                                                                                                      | `yarn jest --watchman=false packages/data-server-wrapper/__tests__/dataServerWrapperRoutes.test.ts`；`yarn workspace @pennyspring/data typecheck` | T2   |
| T4  | 新增 `ROOT_ROUTES.RecordQuery`、路由参数、Stack 注册；明细页筛选条加入「更多筛选」入口并带入当前月份（保持 ScrollView 子节点数量与吸顶索引不变）；创建查询页骨架与 `useRecordQuery` 数据 hook                                                                                                              | `yarn typecheck`；`yarn jest --watchman=false __tests__/recordQueryEntry.test.tsx`；手工确认入口导航参数                                          | T3   |
| T5  | 查询页筛选浮层、已应用条件 chips、概览卡、按日列表、分页加载更多、下拉刷新、记录详情 / 编辑 / 删除、空态 / 加载 / 错误态；筛选预览计数防抖；账本切换与记录版本刷新                                                                                                                                         | `yarn typecheck`；`yarn jest --watchman=false __tests__/recordQueryScreen.test.tsx`；筛选与分页纯函数测试                                         | T4   |
| T6  | 新增 ECharts 环形占比图与趋势柱状图、图例排行与下钻、口径切换、转账转出/转入切换；复用 `EChartView`、`categoryPalette`；把 `useMeasuredWidth` 移到 `src/component/` 并更新旧引用；`RecordRow` 增加 `metaMode`                                                                                              | `yarn typecheck`；图表数据与下钻条件纯函数测试；首页图表现有测试无回归                                                                            | T5   |
| T7  | 新建 `docs/spec/record-query.md` 并登记 spec 索引；更新计划索引；收口评审 ADR；运行全量检查；整理账本决策去向与遗留限制                                                                                                                                                                                    | `yarn lint`、`yarn typecheck`、`yarn test`、`yarn format:check` 全部通过；规格与代码同步                                                          | T6   |

### 任务边界

- 所有任务：不新增顶层 API group、不新增数据库表/迁移、不引入新依赖、不改 `packages/pennyspring-ui` 公共组件、不做旧服务端兼容层。
- T1 / T2：只允许 Drizzle 查询构建器；不写 SQL 聚合函数或数据库日期函数；实现集中在 `services/record-query-service.ts`，只保留一个私有条件构造 helper，不建通用查询抽象；`record-service.ts` 保持原有读写逻辑。
- T3：只加两个方法包装与可达测试；不改服务端路由实现。
- T4：只做路由、入口与页面骨架；不在本任务实现筛选浮层与图表。
- T5：只做查询页 UI 与请求编排；不改数据层，不动图表组件。
- T6：只做图表与下钻展示；不改数据层接口；`RecordRow` 新 prop 默认值必须保持首页行为不变。

## 涉及位置

| 位置                                                                     | 改动                                                                  |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `packages/data/src/services/types.ts`                                    | 新增查询 / 统计输入输出类型                                           |
| `packages/data/src/services/record-query-service.ts`                     | 新增 `getRecordQuery`、`getRecordStats` 与私有条件构造 helper         |
| `packages/data/src/services/record-service.ts`                           | 保持原有记录读写逻辑不变                                              |
| `packages/data/src/services/index.ts`                                    | 导出新函数与类型                                                      |
| `packages/data/src/api-factory.ts`                                       | record 组增加两个包装                                                 |
| `packages/data/__tests__/record-query-service.test.ts`                   | 查询过滤 / 分页 / 标签去重测试                                        |
| `packages/data/__tests__/record-query-stats.test.ts`                     | 口径 / 维度 / 趋势 / 时区测试                                         |
| `packages/data-server-wrapper/__tests__/dataServerWrapperRoutes.test.ts` | 新方法路由可达测试                                                    |
| `src/navigation/routes.ts` / `types.ts` / `RootStackNavigator.tsx`       | 新增 `RecordQuery` 路由与参数                                         |
| `src/screens/home/tabs/DetailTabScreen.tsx`                              | 筛选条「更多筛选」入口；吸顶索引保持不变                              |
| `src/screens/recordQuery/RecordQueryScreen.tsx`                          | 查询页主界面                                                          |
| `src/screens/recordQuery/useRecordQuery.ts`                              | 筛选态、统计与分页请求编排                                            |
| `src/screens/recordQuery/components/`                                    | 筛选浮层、概览卡、图例、环形图、趋势图、日期/金额工具                 |
| `src/screens/home/tabs/detail/RecordRow.tsx`                             | 可选 `metaMode`（默认 `time`）                                        |
| `src/component/useMeasuredWidth.ts`                                      | 从 chart 目录上移，供旧图表与新图表共用                               |
| `src/component/EChartView.tsx`                                           | 注册 `TitleComponent`，支持环形图中心标题；现有图表无 `title`，无回归 |
| `docs/spec/record-query.md` / `docs/spec/README.md`                      | 新规格与索引                                                          |
| `docs/plan/README.md`                                                    | 计划索引登记                                                          |

## 简单性检查

- 新增抽象/层次：仅新增一个 `record-query-service` 私有条件构造 helper，当前使用方为计数、ID 分页、明细行、统计；去掉会导致四套 WHERE 条件重复且口径漂移。查询/统计独立成文件只是文件组织，避免 `record-service` 超过 800 行；没有仓库、策略、工厂、注册表或通用 DTO。
- 仅转发包装、单实现抽象、单次使用类型、空扩展点：`api-factory` 的两行包装是既有模式，用于远程代理；其余无。查询页组件全部有当前真实使用方。
- 共享改动：`useMeasuredWidth` 有首页图表与新图表两个真实使用方；`RecordRow.metaMode` 有首页（默认）与查询页（asset）两个真实使用方。

## 验收标准

- 入口：明细页点击「更多筛选」进入查询页，初始时间区间对应进入时月份；返回明细页状态不丢。
- 筛选：时间预设 / 自定义、分类、叶子类型、标签、资产、金额、关键词可组合；空条件=不限；条件 chips 可移除；重置恢复近 3 月。
- 列表：按日分组、时间倒序；每页 50 条；加载更多不重复、不跳过；下拉刷新；点击记录可查看详情并支持编辑跳转与删除确认。
- 概览：支出 / 收入 / 结余 / 笔数正确；转账单独一行且不计入收支。
- 占比：支出 / 收入 / 转账三口径独立；类型 / 标签 / 资产维度正确；转账资产可切转出 / 转入；标签多计有脚注；图例点击可下钻并回到列表，且下钻后锁定当前口径。
- 趋势：支出 / 收入 / 转账三口径独立；日 / 周 / 月桶正确（周一一周起）；时区偏移与设备一致；超过 12 个桶时明确提示只展示最近 12 桶。
- 网络：本地账本正常；远程账本在新版服务端正常；旧服务端缺方法时显示错误与升级提示，不出现回退数据。
- 质量：`yarn lint`、`yarn typecheck`、`yarn test`、`yarn format:check` 全部通过；无 schema / migration 变更。
- 文档：新 spec 与代码同一收尾提交；索引有效；计划与账本记录最终状态。

## 风险与开放项

- 统计聚合会读取筛选范围内全部记录；超长时间范围 + 大数据量时服务端内存与耗时上升。本期不设硬上限，需在验收时用大数据量样本观察；如不可接受，后续单独加范围提示或分桶统计。
- 时区偏移为单次请求的固定值；跨夏令时区间可能有一个小时的桶边界偏差，本期接受并在 spec 的开放问题中注明。
- 关键词使用 SQLite `LIKE` 通配符语义，输入 `%` / `_` 会影响匹配范围；本期不转义。
- `RecordRow.metaMode` 与 `useMeasuredWidth` 移动会触及现有文件，必须回归首页明细与图表测试。
- ECharts 环形图 / 柱状图需在真机确认渲染与触摸下钻；agent 只能做渲染器测试与类型校验，真机验收需用户执行。
- 转账统计已按本金修正；查询列表行与金额筛选仍沿用 `finalAmount`（手续费），同屏可能出现口径差异，作为已知边界在 spec 开放问题记录。
- 趋势图最多展示最近 12 个桶并在 UI 明确提示；全区间数据仍参与「全部合计」。
- 旧版服务端必须升级后才能使用查询页；这是已确认的兼容取舍，没有回退路径。

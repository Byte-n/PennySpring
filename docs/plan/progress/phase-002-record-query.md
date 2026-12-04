# Phase 002 执行账本

- 计划：`docs/plan/phase-002-record-query.md`
- 总体状态：已完成
- Worktree：`/Users/xzl/Desktop/PennySpring/.worktrees/record-query`
- 分支：`worktrees/record-query`
- 基线提交：`aaf07e704dd670ecf6b28340a317a3352a5915ad`
- 合并基线：`9e697ae9`（main，含远程数据服务版本门禁）
- 当前 HEAD：`cfaa6ba2`（rebase 后的实施提交）
- 收尾提交：本文件所在提交
- 工作区：干净（收尾提交后）
- 当前任务：无
- 最近更新：2026-12-04 21:17 +0800

## 任务

| ID  | 任务                               | 状态   | 实现结果                                                                                                                                                          | 验证结果                                                                                             |
| --- | ---------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| T1  | 数据层查询与分页                   | 已完成 | 新增 RecordQueryFilter/Row/Result 与 getRecordQuery：条件构造、计数、ID 分页、标签去重                                                                            | data typecheck 通过；9 suites / 62 tests 通过                                                        |
| T2  | 数据层统计聚合                     | 已完成 | 新增 getRecordStats（三口径、类型/标签/资产、日周月趋势、时区偏移、标签多计）；查询/统计拆到 record-query-service.ts                                              | data typecheck 通过；10 suites / 72 tests 通过；record-service 687 行、record-query-service 651 行   |
| T3  | API 包装与路由可达                 | 已完成 | api-factory 新增 getQuery/getStats 包装；路由测试证明 record 组两个新方法可达，服务端零改动                                                                       | data 与 wrapper typecheck 通过；wrapper 3 suites / 28 tests 通过                                     |
| T4  | 路由、入口与页面骨架               | 已完成 | 新增 RecordQuery 路由与参数；明细筛选条加「更多筛选」入口并带入月份，sticky 索引不变；新增查询页骨架与 useRecordQuery 首屏请求                                    | typecheck 通过；入口/初始 filter/明细回归 3 suites / 6 tests 通过；相关回归 8 suites / 43 tests 通过 |
| T5  | 筛选、概览、列表与请求编排         | 已完成 | 筛选浮层（时间/分类/类型/标签/资产/金额/关键词、预览计数）、条件 chips、概览卡、按日列表、加载更多、详情/编辑/删除、错误态；分页竞态与刷新重置                    | typecheck/lint 通过；T5 相关 4 suites / 37 tests 通过；全量回归通过                                  |
| T6  | ECharts 占比、趋势、下钻与方向切换 | 已完成 | ECharts 环形占比 + 趋势柱状图、口径/维度/方向切换、图例下钻、标签多计脚注；列表行资产副标题；useMeasuredWidth 上移                                                | typecheck/lint 通过；分析与图表 6 suites / 31 tests 通过；全量回归通过                               |
| T7  | 规格、索引、总体验收与收口         | 已完成 | 整体审查；修复转账统计本金（P0）、下钻锁口径/趋势截断提示/加载更多去重（P1）、重置近 3 月/去掉重复首屏请求（P2）；新建 spec/ADR、更新索引、冻结计划、压缩实施提交 | lint/typecheck 通过；全量 239 suites / 2240 tests 通过；prettier 全量通过                            |

## 决策去向

| 决策                                                   | 类型 | 落点                                                        | 状态   |
| ------------------------------------------------------ | ---- | ----------------------------------------------------------- | ------ |
| 新增 `record.getQuery` / `record.getStats`，旧方法不动 | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 统计在数据层聚合，客户端只消费结果                     | ADR  | `docs/adr/0002-record-query-data-layer-no-legacy-compat.md` | 已采纳 |
| 支出 / 收入 / 转账三口径独立                           | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 标签命中即计入                                         | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 转账资产支持转出 / 转入，下钻锁定口径                  | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 转账统计金额按本金，不使用 finalAmount（手续费）       | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 旧版服务端不兼容，直接报错                             | ADR  | `docs/adr/0002-record-query-data-layer-no-legacy-compat.md` | 已采纳 |
| 时间桶使用客户端时区偏移                               | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 50 条/页、类型只列叶子、关键词 LIKE、半开时间区间      | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 趋势最多展示最近 12 桶并显式提示                       | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 重置恢复近 3 月                                        | spec | `docs/spec/record-query.md`                                 | 已合并 |
| 查询/统计拆到独立 service 文件                         | 丢弃 | 文件组织实现细节，避免 record-service 超过 800 行           | 已丢弃 |
| 基线 Prettier 漂移修复                                 | 丢弃 | 维护性格式化，无行为变化                                    | 已修复 |
| 数据层测试 harness 重复                                | 丢弃 | 沿用现有测试基线模式；后续触碰时再抽 helpers                | 已丢弃 |

## 当前断点

- 已完成到：T1–T7 全部完成；已 rebase 到 main（含远程数据服务版本门禁），解决 ADR / phase 编号冲突，本计划重编号为 Phase 002、ADR-0002。
- 下一步：无（phase 已完成）。
- 未提交文件：`docs/spec/record-query.md`、`docs/adr/0002-record-query-data-layer-no-legacy-compat.md`、docs 索引、计划冻结与本账本（本收尾提交）。
- 阻塞事项：无功能阻塞。`yarn format:check:kotlin` 因本机未配置 Android SDK 无法执行；本 phase 没有 Kotlin 改动，需用户在有 SDK 的环境确认。

## 总体验收

- [x] `yarn lint` 通过
- [x] `yarn typecheck` 通过
- [x] `yarn test` 通过（239 suites / 2240 tests）
- [x] `yarn format:check:prettier` 通过
- [x] `yarn format:check:swift` 通过（完整检查中已执行）
- [ ] `yarn format:check:kotlin`：本机缺少 Android SDK，无法执行；本 phase 无 Kotlin 改动，待用户环境确认
- [x] 规格已与代码同步
- [x] ADR 索引已更新
- [x] 计划索引已更新
- [x] 决策去向已登记
- [x] 文档索引已同步；根 README / TODO 无相关条目，无需改动
- [x] 收口已压缩为计划、实施、收尾三个提交

## 遗留限制

- ECharts 环形图 / 柱状图与图例触摸下钻仅完成渲染器 mock 与纯函数测试，真机 Skia 渲染与触摸需用户验收。
- 转账统计已按本金；查询列表行与金额筛选仍沿用 `finalAmount`（手续费），同屏可能出现口径差异，待后续统一。
- 统计会读取筛选范围内全部记录，超长时间范围与大数据量的性能需观测；本期未设硬上限。
- 时区按单次请求固定偏移计算，跨夏令时区间可能有一小时的桶边界偏差。
- 关键词使用 SQLite `LIKE` 通配符语义，输入 `%` / `_` 会扩大匹配范围，本期不转义。
- 标签命中即计入，占比合计可能超过 100%，UI 已有脚注说明。
- 旧版网络服务端必须升级后才能使用查询页，没有兼容回退路径。
- 全量测试存在既有的 worker 强制退出提示（agent 计时器），不影响 239 suites / 2240 tests 全部通过。

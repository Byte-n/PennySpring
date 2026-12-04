# Phase 0001 执行账本

- 计划：`docs/plan/phase-0001-record-query.md`
- 总体状态：未开始
- Worktree：`/Users/xzl/Desktop/PennySpring/.worktrees/record-query`
- 分支：`worktrees/record-query`
- 基线提交：`aaf07e704dd670ecf6b28340a317a3352a5915ad`
- 当前 HEAD：`aaf07e704dd670ecf6b28340a317a3352a5915ad`
- 工作区：有未提交改动（计划与账本）
- 当前任务：无
- 最近更新：2026-12-04 16:45 +0800

## 任务

| ID  | 任务                               | 状态   | 实现结果 | 验证结果 |
| --- | ---------------------------------- | ------ | -------- | -------- |
| T1  | 数据层查询与分页                   | 未开始 | —        | —        |
| T2  | 数据层统计聚合                     | 未开始 | —        | —        |
| T3  | API 包装与路由可达                 | 未开始 | —        | —        |
| T4  | 路由、入口与页面骨架               | 未开始 | —        | —        |
| T5  | 筛选、概览、列表与请求编排         | 未开始 | —        | —        |
| T6  | ECharts 占比、趋势、下钻与方向切换 | 未开始 | —        | —        |
| T7  | 规格、索引、总体验收与收口         | 未开始 | —        | —        |

## 决策去向

| 决策                                                   | 类型            | 落点                        | 状态       |
| ------------------------------------------------------ | --------------- | --------------------------- | ---------- |
| 新增 `record.getQuery` / `record.getStats`，旧方法不动 | spec / 局部决策 | `docs/spec/record-query.md` | 待收口     |
| 统计在数据层 service 内 JS 聚合                        | ADR 候选        | 收口评估                    | 待收口     |
| 支出 / 收入 / 转账三口径独立                           | spec            | `docs/spec/record-query.md` | 待收口     |
| 标签命中即计入                                         | spec            | `docs/spec/record-query.md` | 待收口     |
| 转账资产支持转出 / 转入                                | spec            | `docs/spec/record-query.md` | 待收口     |
| 旧版服务端不兼容，直接报错                             | ADR 候选        | 收口评估                    | 待收口     |
| 时间桶使用客户端时区偏移                               | spec / 局部决策 | `docs/spec/record-query.md` | 待收口     |
| 50 条/页、类型只列叶子、关键词 LIKE 不转义             | 局部决策        | 本计划                      | 仅本期有效 |

## 当前断点

- 已完成到：计划与账本初稿已写入 worktree，尚未提交。
- 下一步：提交计划与账本，作为实施基点；然后开始 T1。
- 未提交文件：`docs/plan/phase-0001-record-query.md`、`docs/plan/progress/phase-0001-record-query.md`
- 阻塞事项：无

## 总体验收

- [ ] `yarn lint` 通过
- [ ] `yarn typecheck` 通过
- [ ] `yarn test` 通过
- [ ] `yarn format:check` 通过
- [ ] 规格已与代码同步
- [ ] ADR 索引已更新
- [ ] 计划索引已更新
- [ ] 决策去向已登记
- [ ] README 已同步
- [ ] 收口已压缩为计划、实施、收尾三个提交

## 遗留限制

- 无

# 实施计划索引

文档入口：[`docs/README.md`](../README.md)。

本目录保存当前仓库中的 phase 计划。范围与验收以计划为准；当前任务、执行空间与恢复入口以 `progress/`
账本为准。ADR、spec 与 phase 的维护规则见 [`docs/README.md`](../README.md)。

| 编号 | 主题                       | 状态   | 计划                                                           | 账本                                                                             | 关联 ADR                                                            |
| ---- | -------------------------- | ------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 001  | 远程数据服务客户端版本门禁 | 已完成 | [phase-001-api-version-gate.md](phase-001-api-version-gate.md) | [progress/phase-001-api-version-gate.md](progress/phase-001-api-version-gate.md) | [ADR-0001](../adr/0001-api-version-gate.md)                         |
| 002  | 记录查询与分析页           | 已完成 | [phase-002-record-query.md](phase-002-record-query.md)         | [progress/phase-002-record-query.md](progress/phase-002-record-query.md)         | [ADR-0002](../adr/0002-record-query-data-layer-no-legacy-compat.md) |

状态取值：`未开始 / 进行中 / 已完成 / 已取消`；无账本的存量计划标为 `历史计划（无账本）`。

- 新增计划时在本表登记；收口时更新状态，并在账本记录最终 HEAD 与遗留限制。
- 已清理的计划以 git 历史为准，不在本表保留链接。

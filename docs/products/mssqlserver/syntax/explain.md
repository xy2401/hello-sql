# 执行计划与调优红线

本页整理 SQL Server（T-SQL）排查慢查询时的黄金剖析命令、`logical reads` 调优准则与 TempDB Spill / Memory Grant 诊断要点。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测 `logical reads` 与执行计划见 [SQL Server 示例数据操作](../sample-data-ops)。

## 1. 静态预估 vs 实际执行剖析 {#explain}

- **静态预估计划（不执行后续 SQL）**：`SET SHOWPLAN_XML ON;`（开启后后续语句只编译不执行，用完务必立刻 `SET SHOWPLAN_XML OFF;`）。
- **实际执行剖析黄金组合**：`SET STATISTICS IO, TIME ON;` 搭配 `SET STATISTICS XML ON;`（或在 SSMS / Azure Data Studio 开启“包含实际执行计划”）。

::: warning 写操作安全红线
`SET STATISTICS XML ON` 会**真实执行目标语句**；对 `INSERT / UPDATE / DELETE / MERGE` 做实测剖析时，务必包裹在 `BEGIN TRAN; ... ROLLBACK TRAN;` 中，并在结束后关闭会话级 XML 开关！
:::

```sql
SET STATISTICS IO, TIME ON;
SET STATISTICS XML ON;

SELECT TOP (20) OrderId, TotalAmount
FROM dbo.Orders
WHERE Status = N'PAID' AND CreatedAt >= '2026-10-01T00:00:00'
ORDER BY CreatedAt DESC;

-- 剖析结束务必关闭会话级 XML 开关！
SET STATISTICS XML OFF;
SET STATISTICS IO, TIME OFF;
```

---

## 2. 核心诊断指标清单

拿到实际执行计划与 `STATISTICS IO` 输出后，优先按以下三项定位根因：

1. **盯紧 `logical reads`（逻辑读 8KB 数据页数）**：毫秒耗时易受缓存冷热和 CPU 抖动干扰，而将逻辑读从 50,000 页降到 15 页是实打实的算法级优化。
2. **检查扫描算子与回表（Key Lookup）**：确认走 `Index Seek` 而非大表 `Clustered Index Scan`；关注高频 **Key Lookup（键查找回表）**——可通过在非聚集索引上 `INCLUDE (col1, col2)` 构建覆盖索引彻底消除。
3. **核对估算行数（Estimated Number of Rows）与实际行数偏差**：严重低估会导致优化器选错 Nested Loops 并在 Sort / Hash Match 阶段触发 **TempDB Spill（落盘告警）**；严重高估则会申请超大 **Memory Grant** 阻塞并发查询。

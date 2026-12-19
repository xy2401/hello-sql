# 执行计划与调优红线

本页整理 PostgreSQL 排查慢查询时的黄金剖析命令、核心诊断信号与线上操作安全红线。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测执行计划与耗时见 [PostgreSQL 示例数据操作](../sample-data-ops)。

## 1. 预估计划 vs 真实执行剖析 {#explain}

- **静态预估计划（不执行语句）**：`EXPLAIN <sql>`；排查参数化查询的通用计划（Generic Plan）使用 PG 16+ `EXPLAIN (GENERIC_PLAN) <sql>`。
- **真实执行剖析（黄金命令）**：`EXPLAIN (ANALYZE, BUFFERS, VERBOSE) <sql>`（**PG 18 起 `EXPLAIN ANALYZE` 默认自动开启 `BUFFERS`**，无需额外手写）。

::: warning 写操作安全红线
`EXPLAIN ANALYZE` 会**真实执行 `INSERT / UPDATE / DELETE / MERGE`**！对任何写语句进行实测剖析时，必须包裹在事务中显式 `ROLLBACK`。
:::

```sql
-- 安全剖析 DELETE 语句的真实扫描量与缓存命中
BEGIN;
EXPLAIN (ANALYZE, BUFFERS, TIMING ON)
DELETE FROM expired_sessions
WHERE expires_at < now();
ROLLBACK;
```

---

## 2. 核心诊断信号清单

拿到 `EXPLAIN (ANALYZE, BUFFERS)` 输出后，优先按以下四项定位根因：

1. **基数估算偏差（`rows` vs `actual rows * loops`）**：
   - 若两者相差一个数量级以上，优先检查是否缺少多列相关性统计（`CREATE STATISTICS`）或表统计信息过期（执行 `ANALYZE table_name`）。
2. **回表过滤浪费（`Index Cond` vs `Rows Removed by Filter`）**：
   - 大量行在回表读取堆页后才被 `Filter` 丢弃，说明复合索引缺列、列顺序违反「等值优先、范围在后」，或参数类型隐式转换导致条件未能下推至索引扫描。
3. **缓存命中与物理读（`Buffers: shared hit` vs `read`）**：
   - `shared read` 偏高说明热数据未命中 Shared Buffers；结合 `Heap Fetches` 检查 Index Only Scan 是否因长时间未 `VACUUM`（Visibility Map 未更新）而退化为频繁回表。
4. **内存落盘溢写（`temp read/written` 与 `external merge Disk`）**：
   - 出现 `Sort Method: external merge Disk` 或 Hash Join `Batches > 1` 且伴随 `temp written`，说明单个算子内存超过 `work_mem` 触发磁盘溢写，可在会话级适当调大 `work_mem` 或通过索引消除排序。

::: tip 降低高频循环计时开销
遇到百万次 Nested Loop 内表循环时，操作系统时钟调用本身可能明显拉高 `EXPLAIN ANALYZE` 耗时；仅需核对真实行数与缓存命中时，可改用 `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)`。
:::

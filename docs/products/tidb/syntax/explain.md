# 执行计划与调优红线

本页整理 TiDB 8.5 LTS 排查分布式慢查询时的黄金剖析命令与阅读执行计划的四把钥匙。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与执行计划见 [TiDB 示例数据操作](../sample-data-ops)。

## 1. 预估计划 vs 真实执行剖析 {#explain}

- **静态预估计划（不执行语句）**：`EXPLAIN <sql>` 查看逻辑/物理算子、下推层级与预估 `estRows`。
- **真实执行剖析（黄金命令）**：**`EXPLAIN ANALYZE <sql>`** 真实运行语句并返回 TiDB Server 与 TiKV / TiFlash 全链路耗时、Coprocessor RPC 与 RocksDB 扫描指标。

::: warning 写操作剖析安全红线
`EXPLAIN ANALYZE` 会**真实执行 `INSERT / UPDATE / DELETE`**！剖析写语句时务必包在显式 `BEGIN; ... ROLLBACK;` 事务中，或先用只读 `EXPLAIN` 核对扫描路径。
:::

```sql
EXPLAIN ANALYZE
SELECT status, COUNT(*) AS cnt, SUM(total_cents) AS gmv
FROM orders
WHERE created_at >= '2026-10-01 00:00:00'
  AND created_at <  '2026-10-02 00:00:00'
GROUP BY status;
```

---

## 2. 阅读 TiDB 执行计划的四把钥匙

1. **`estRows` vs `actRows`**：
   - 若两者相差十倍以上，说明统计信息陈旧或直方图缺失，执行 `ANALYZE TABLE tbl` 刷新。
2. **`task` 列（`root` vs `cop[tikv]` / `cop[tiflash]`）**：
   - 确认过滤 `Selection` 与预聚合 `StreamAgg` / `HashAgg` 是否成功下推到了 `cop[tikv]` 或 `cop[tiflash]`，而非把全表原数据拉回 `root`（TiDB Server）单点硬算。
3. **`execution info`**：
   - 关注 `time`（累计墙钟时间）、`loops`、`cop_task: {num, max, proc_keys}` 以及 `rocksdb: {key_skipped_count, block: {cache_hit_count}}`；
   - 若 `key_skipped_count` 远大于 `actRows`，常见于大量近期删除/更新留下的 MVCC 历史版本扫描。
4. **`memory` 与 `disk`**：
   - 识别单查询内存峰值与是否触发临时磁盘落盘（Spill），排查是否接近 `tidb_mem_quota_query` 上限。

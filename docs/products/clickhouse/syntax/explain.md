# 执行计划与调优红线

本页整理 ClickHouse 排查慢查询、核验主键与跳数索引 Granules 剪枝率以及通过 `system.query_log` 定位 OOM / 读放大指纹的核心命令。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测颗粒剪枝计划见 [ClickHouse 示例数据操作](../sample-data-ops)。

## 1. 静态索引剪枝核验与真实运行剖析 {#explain}

- **静态索引剪枝核验**：使用 **`EXPLAIN PLAN indexes = 1 <sql>`** 查看主键（`PrimaryKey`）与二级跳数/倒排索引（`Skip`）分别把 `Parts` 与 **`Granules`（默认每颗粒 8,192 行）** 从多少裁剪到了多少；查并行线程拓扑用 `EXPLAIN PIPELINE <sql>`。
- **真实运行剖析与 `system.query_log`**：单次算子级实测用 `EXPLAIN ANALYZE <sql>`；线上压测与生产排障首选直接聚合 `system.query_log`（按 `normalized_query_hash` 查看真实 `read_rows`、`read_bytes`、`memory_usage` 与 P95/P99 耗时）。

::: warning ClickHouse ≥25.9 静态跳数索引核验注意
新版默认开启了查询条件缓存与读取期延迟跳数索引评估，若单独跑 `EXPLAIN PLAN indexes = 1` 核对静态跳数索引剪枝率，**必须在句末加上 `SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0`** 才能看到完整的静态索引裁剪统计！
:::

```sql
-- 1. 精确核对主键与二级索引的 Granules（8192 行/颗粒）裁剪比例
EXPLAIN PLAN indexes = 1
SELECT count()
FROM app_logs
WHERE service = 'auth' AND hasAllTokens(message, 'invalid token')
SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0;

-- 2. 从 system.query_log 排查近 1 小时内存峰值或扫描行数最高的慢查询指纹
SELECT
  normalized_query_hash,
  any(query) AS sample_query,
  count() AS exec_cnt,
  quantile(0.95)(query_duration_ms) AS p95_ms,
  max(memory_usage) AS peak_mem_bytes,
  sum(read_rows) AS total_read_rows
FROM system.query_log
WHERE type = 'QueryFinish' AND event_time >= now() - INTERVAL 1 HOUR
GROUP BY normalized_query_hash
ORDER BY p95_ms DESC
LIMIT 10;
```

---

## 2. 核心诊断重点清单

1. **PrimaryKey 剪枝率**：若 `PrimaryKey` 后的 `Granules` 几乎未缩减，说明 `WHERE` 条件未命中 `ORDER BY` 排序键前缀，或对排序键列施加了函数变换。
2. **内存峰值与 `max_memory_usage`**：结合 `system.query_log.memory_usage` 排查是否误把大表放在 `JOIN` 右侧，或在十亿级高基数列上运行了精确 `uniqExact()` / `groupArray()`。
3. **分布式读放大**：分布式表查询若 `read_rows` 异常偏高，检查是否遗漏 `GLOBAL JOIN` 或在无过滤条件下滥用了 `FINAL`。

# 执行计划与调优红线

本页整理 CockroachDB 25.2 排查分布式慢查询时的黄金剖析命令与 KV Span 诊断清单。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与执行计划见 [CockroachDB 示例数据操作](../sample-data-ops)。

## 1. 预估计划 vs 真实执行剖析 {#explain}

- **静态预估计划（不执行语句）**：`EXPLAIN <sql>`（或 `EXPLAIN (OPT, VERBOSE) <sql>`）不执行语句，展示代价优化器选定的 KV Span 与是否触发回表 `index join`。
- **真实执行剖析（黄金命令）**：**`EXPLAIN ANALYZE <sql>`** 真实运行并返回每个分布式算子的精确耗时与 KV 交互统计。

::: warning 写操作剖析安全红线
`EXPLAIN ANALYZE` 会**真实执行 `INSERT / UPDATE / UPSERT / DELETE`**！剖析写语句时必须包裹在 `BEGIN; ... ROLLBACK;` 事务内，避免产生真实数据变更。
:::

```sql
EXPLAIN ANALYZE
SELECT id, customer_id, status, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND (created_at, id) < ('2026-10-01 07:00:00+00'::timestamptz, 840)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. 核心关注指标清单

1. **`spans`（KV 区间剪枝）**：
   - `LIMITED SCAN` / 精确区间代表索引前缀剪枝生效；出现 `FULL SCAN` 代表全表 Range 扫描，需检查索引列顺序或谓词写法。
2. **`KV time`、`rows decoded`、`batches`、`regions`**：
   - 核验实际从 Pebble 存储层解码了多少 KV 键值对、发起了几次跨节点 Batch RPC 以及是否跨区域访问了远端副本（报表读可考虑 `AS OF SYSTEM TIME follower_read_timestamp()`）。
3. **是否存在非预期的 `index join`**：
   - 高频点查/列表查询若出现高基数 `index join`，说明二级索引未覆盖查询投影列，优先通过 `STORING (col1, col2)` 改造为单趟覆盖扫描，彻底消除回表 RPC。

# 前缀聚合、BYPASS CACHE 与 Top-N

ScyllaDB 针对在线低延迟点查与可控单分区统计提供了 `GROUP BY` 前缀聚合、**`BYPASS CACHE`** 缓存保护子句以及 **`PER PARTITION LIMIT`** 批量分组 Top-N 等专属能力。

## 1. 单分区前缀 `GROUP BY` 与 `BYPASS CACHE` {#aggregation}

- **单分区前缀 `GROUP BY`**：在已限定 `Partition Key` 的前提下，ScyllaDB 支持按聚簇列的最左前缀执行 `GROUP BY` 统计（如按分区内的 `bucket_15m` 聚簇列汇总 `COUNT(*)`、`SUM(total_cents)`、`MAX(latency_ms)`）（跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)）。
- **ScyllaDB 专属救命子句 `BYPASS CACHE`**：ScyllaDB 不依赖 Linux Page Cache，而是由每个 CPU Shard 自主管理内存行缓存（Row Cache）。当后台跑离线大范围对账或区间扫描查询时，在语句末尾加上 **`BYPASS CACHE`**，即可让本次大扫描绕过 Row Cache 更新，**防止离线批处理冲刷掉在线低延迟点查的热数据缓存**！

```sql
-- 限定单分区按 15 分钟桶前缀聚合，并加 BYPASS CACHE 保护在线热缓存
SELECT bucket_15m, COUNT(*) AS req_cnt, MAX(latency_ms) AS max_latency_ms
FROM api_metrics_by_service
WHERE service_name = 'checkout-gw'
GROUP BY bucket_15m
BYPASS CACHE;
```

---

## 2. 无 `JOIN` 下的物化视图、局部索引与静态列 {#joins}

ScyllaDB 不支持表间 `JOIN`（跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)），多维读取依赖查询驱动建模：

- **同分区父子合并**：用 `STATIC` 静态列在单分区内共享父实体信息，一次查询取回父属性与子明细。
- **局部二级索引与物化视图**：按主分区键内二级字段筛选优先使用局部二级索引 `CREATE INDEX ON tbl ((tenant_id), status)`（基础表与索引同处同一 CPU Shard）；跨分区维度的只读视图可按需使用 Materialized View，但需评估基表写入时的异步视图写放大。

```sql
-- 同一分区内用局部二级索引支撑按状态筛选，避免跨核/跨节点关联
SELECT tenant_id, created_at, order_id, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-sh-01'
  AND status = 'PAID'
LIMIT 20;
```

---

## 3. 原生 `PER PARTITION LIMIT` 分组 Top-N {#window}

- **批量取每组 Top-N 利器**：结合 `WHERE category IN ('compute', 'storage', 'network')` 与聚簇倒序定义 `CLUSTERING ORDER BY (revenue_cents DESC, sku ASC)`，使用 **`PER PARTITION LIMIT 2`** 即可在一次 CQL 请求中直接取回**每个品类排名前 2 的商品**（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）。
- **扇出控制红线**：`IN` 列表元素应控制在**个位数以内**，避免协调节点向过多节点与 CPU Shard 并发扇出导致尾延迟放大。

```sql
-- 一次 CQL 请求直接取回 3 个品类各自营收排名前 2 的商品
SELECT category, sku, title, revenue_cents
FROM category_revenue_rank
WHERE category IN ('compute', 'storage', 'network')
PER PARTITION LIMIT 2;
```

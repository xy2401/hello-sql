# 聚合、分桶、关联与窗口函数

本页整理 CockroachDB 25.2 在条件聚合、时间/数值分桶补零、`STORING` 覆盖索引消除跨节点回表、`LATERAL` 横向关联以及窗口 Top-N 中的高频写法。

## 1. 条件聚合、`date_trunc` / 步长规整与 `generate_series` 空桶补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合与近似去重**：原生支持 SQL 标准 `COUNT(*) FILTER (WHERE ...)`；无内置 HLL 函数时对高基数列可结合预聚合表或分布式向量化引擎执行 `COUNT(DISTINCT)`。
- **时间/数值分桶与空桶补零**：支持 `date_trunc` 及基于 Unix 秒级时间戳步长取整（或 `width_bucket` 数值分档），搭配 `generate_series` 生成连续时间轴后 `LEFT JOIN` 补 0：

```sql
WITH spine AS (
  SELECT generate_series(
    '2026-10-01 00:00:00+00'::timestamptz,
    '2026-10-01 01:45:00+00'::timestamptz,
    INTERVAL '15 minutes'
  ) AS bucket
),
agg AS (
  SELECT
    to_timestamp(floor(extract(epoch FROM created_at) / 900) * 900) AS bucket,
    count(*) AS total_requests,
    count(*) FILTER (WHERE http_status >= 500) AS error_5xx,
    round(avg(latency_ms)::numeric, 1) AS avg_latency_ms
  FROM api_logs
  WHERE created_at >= '2026-10-01 00:00:00+00'
    AND created_at <  '2026-10-01 02:00:00+00'
  GROUP BY 1
)
SELECT
  s.bucket,
  COALESCE(a.total_requests, 0) AS total_requests,
  COALESCE(a.error_5xx, 0) AS error_5xx,
  a.avg_latency_ms
FROM spine AS s
LEFT JOIN agg AS a USING (bucket)
ORDER BY s.bucket;
```

---

## 2. `LATERAL`、Lookup Join、`STORING` 覆盖索引与 `DISTINCT ON` {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **完整关联与递归能力**：完整支持 `FULL OUTER JOIN`、`LEFT JOIN LATERAL (...) ON TRUE` 与 `WITH RECURSIVE`。
- **`STORING` 覆盖索引消除跨节点回表 RPC**：在分布式 KV 架构中，二级索引回主表（Index Join）意味着额外的跨节点 RPC！高频读查询务必在二级索引上用 **`STORING (col1, col2)`**（等价于 SQL 标准 `INCLUDE`）覆盖查询所需投影列，消除回表 RPC。
- **分组 Top-1 首选 `DISTINCT ON`**：单表每组取最新一条记录直接写 `SELECT DISTINCT ON (device_id) ... ORDER BY device_id, ts DESC`。

```sql
-- 1. LATERAL 横向取每位 VIP 客户金额最高前 2 笔订单
SELECT c.id, c.name, o.id AS order_id, o.total_cents
FROM customers AS c
LEFT JOIN LATERAL (
  SELECT id, total_cents
  FROM orders
  WHERE customer_id = c.id AND status = 'PAID'
  ORDER BY total_cents DESC, id DESC
  LIMIT 2
) AS o ON TRUE
WHERE c.tier = 'VIP';

-- 2. 分组 Top-1：DISTINCT ON 取每个设备最新上报（配 (device_id, ts DESC) STORING (...) 索引）
SELECT DISTINCT ON (device_id)
  device_id, ts, payload
FROM device_heartbeats
ORDER BY device_id, ts DESC;
```

---

## 3. 窗口函数与分组 Top-N {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **通用分组 Top-N**：通用 Top-N 使用 CTE + `ROW_NUMBER() OVER (PARTITION BY ...)`；报表型大规模窗口统计建议附加 `AS OF SYSTEM TIME follower_read_timestamp()` 避免与在线写事务争用。

```sql
WITH ranked AS (
  SELECT
    category, sku, revenue_cents,
    ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue_cents DESC, sku ASC) AS rn
  FROM product_sales AS OF SYSTEM TIME follower_read_timestamp()
)
SELECT category, sku, revenue_cents, rn
FROM ranked
WHERE rn <= 3
ORDER BY category, rn;
```

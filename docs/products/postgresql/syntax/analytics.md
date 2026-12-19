# 聚合、分桶、关联与窗口函数

本页整理 PostgreSQL 在统计分析、连续时间/数值分桶补零、横向连接、防环递归以及窗口计算中的高频标准写法。

## 1. 条件聚合、近似去重与分桶补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **单趟条件聚合**：PostgreSQL 9.4+ 原生支持 SQL 标准 `FILTER (WHERE ...)`，比 `SUM(CASE WHEN ...)` 更清晰，且适用于任意聚合函数（含 `AVG`、`ARRAY_AGG`、`JSONB_AGG`）。
- **高基数近似去重**：内核无内置 HLL，超大规模 UV 统计需启用 `postgresql-hll` 扩展（`hll_cardinality(hll_add_agg(hll_hash_bigint(user_id)))`）。
- **时间与数值分桶**：
  - 固定步长时间对齐用 PG 14+ `date_bin(stride, source, origin)`（**注意 `date_bin` 不支持 `'1 month'` / `'1 year'` 等变长日历单位**，自然月/年截断仍用 `date_trunc`）；
  - 数值分桶用 `width_bucket(val, min, max, count)` 或自定义边界数组 `width_bucket(val, ARRAY[0, 60, 80, 90, 100])`；
  - 空桶补零标准模式为 `generate_series(...)` 生成刻度轴后 `LEFT JOIN` 业务表 + `COALESCE`。

```sql
-- 按 15 分钟分桶统计请求总数、5xx 错误数，并对无流量时段自动补 0
WITH spine AS (
  SELECT gs AS bucket
  FROM generate_series(
    TIMESTAMPTZ '2026-10-01 00:00:00+08',
    TIMESTAMPTZ '2026-10-01 05:45:00+08',
    INTERVAL '15 minutes'
  ) AS gs
),
agg AS (
  SELECT
    date_bin('15 minutes', created_at, TIMESTAMPTZ '2026-01-01 00:00:00+08') AS bucket,
    COUNT(*) AS total_cnt,
    COUNT(*) FILTER (WHERE http_status >= 500) AS err_cnt
  FROM api_logs
  WHERE created_at >= TIMESTAMPTZ '2026-10-01 00:00:00+08'
    AND created_at <  TIMESTAMPTZ '2026-10-01 06:00:00+08'
  GROUP BY 1
)
SELECT
  spine.bucket,
  COALESCE(agg.total_cnt, 0) AS total_cnt,
  COALESCE(agg.err_cnt, 0) AS err_cnt
FROM spine
LEFT JOIN agg USING (bucket)
ORDER BY spine.bucket;
```

---

## 2. 横向关联、`DISTINCT ON` 与递归 `CYCLE` 防环 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **`LATERAL` 横向子查询**：每行父记录取子表前 `K` 条用 `LEFT JOIN LATERAL (...) ON TRUE`。
- **分组 Top-1 首选 `DISTINCT ON`**：单表每组取最新一条记录直接写 `SELECT DISTINCT ON (device_id) ... ORDER BY device_id, ts DESC`，配合 `(device_id, ts DESC)` 复合索引无需窗口排序。
- **CTE 物化控制**：PG 12+ 对仅被引用 1 次的非递归 CTE 默认内联以允许谓词下推；多处引用默认物化，必要时可显式写 `AS MATERIALIZED` / `AS NOT MATERIALIZED`。
- **递归 CTE 防环**：PG 14+ 原生支持 `CYCLE id SET is_cycle USING path` 自动检测脏数据环路。

```sql
-- 1. 分组 Top-1：取每个传感器最新一条上报记录（配合 (device_id, reported_at DESC) 索引）
SELECT DISTINCT ON (device_id)
  device_id, reported_at, payload
FROM device_heartbeats
ORDER BY device_id, reported_at DESC;

-- 2. PG 14+ 带原生 CYCLE 防环检测的层级遍历
WITH RECURSIVE org_tree (id, parent_id, name, depth) AS (
  SELECT id, parent_id, name, 1
  FROM departments
  WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id, d.parent_id, d.name, t.depth + 1
  FROM departments AS d
  INNER JOIN org_tree AS t ON d.parent_id = t.id
  WHERE t.depth < 20
) CYCLE id SET is_cycle USING traversal_path
SELECT id, name, depth
FROM org_tree
WHERE NOT is_cycle;
```

---

## 3. 窗口帧陷阱与 `IGNORE NULLS` 前向填充 {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

::: warning `LAST_VALUE` 默认帧陷阱
带 `ORDER BY` 的窗口函数默认帧是 `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`，直接调用 `LAST_VALUE` 只会拿到当前行！如需覆盖整组，务必显式写 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`。
:::

- **前向填充（LOCF）**：**PostgreSQL 19+ 原生支持窗口 `IGNORE NULLS`**（`LAST_VALUE(val) IGNORE NULLS OVER (...)`）；在 PG 18 及更早版本中，用非空累计计数 `COUNT(val) OVER (...)` 划分段落后再套一层 `MAX(val) OVER (PARTITION BY seg)` 模拟：

```sql
-- PG ≤18 前向填充（LOCF）标准写法
WITH segmented AS (
  SELECT
    ts, metric_val,
    COUNT(metric_val) OVER (ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS seg
  FROM metric_samples
)
SELECT ts, metric_val, MAX(metric_val) OVER (PARTITION BY seg) AS filled_val
FROM segmented
ORDER BY ts;
```

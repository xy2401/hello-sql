# 聚合、分桶、关联与窗口函数

本页整理 DuckDB 在列式统计分析、连续时间/数值分桶补零、`ASOF JOIN` 时序对齐、`QUALIFY` 分组 Top-N 以及窗口前向填充与线性插值中的高频写法。

## 1. 条件聚合、HLL 去重与 `time_bucket` 分桶 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **极简分组与条件聚合**：支持 `GROUP BY ALL`（自动按 `SELECT` 中所有非聚合列分组）与标准 `FILTER (WHERE ...)`。
- **HyperLogLog 近似去重**：亿级高基数列上精确 `COUNT(DISTINCT col)` 会构建庞大哈希集；使用内置 **`approx_count_distinct(col)`**（基于 HLL，典型相对误差 1%–2%）可将内存开销降至常数级 KB。
- **时间/数值分桶与空桶补零**：内置 `time_bucket(INTERVAL '15 minutes', ts)`（支持偏移与时区）和 `width_bucket` / `histogram(col)`；空桶补零通过表值函数 `generate_series`（或 `range`）生成连续时间轴后 `LEFT JOIN`：

```sql
-- generate_series 生成连续刻度 + time_bucket + FILTER + approx_count_distinct
WITH spine AS (
  SELECT unnest(generate_series(
    TIMESTAMPTZ '2026-10-01 00:00:00Z',
    TIMESTAMPTZ '2026-10-01 05:45:00Z',
    INTERVAL '15 minutes'
  )) AS bucket
),
agg AS (
  SELECT
    time_bucket(INTERVAL '15 minutes', event_time) AS bucket,
    COUNT(*) AS total_events,
    COUNT(*) FILTER (WHERE latency_ms > 500) AS slow_events,
    approx_count_distinct(session_id) AS approx_sessions
  FROM telemetry
  WHERE event_time >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
    AND event_time <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
  GROUP BY ALL
)
SELECT
  spine.bucket,
  COALESCE(agg.total_events, 0) AS total_events,
  COALESCE(agg.slow_events, 0) AS slow_events,
  COALESCE(agg.approx_sessions, 0) AS approx_sessions
FROM spine
LEFT JOIN agg USING (bucket)
ORDER BY spine.bucket;
```

---

## 2. 横向关联、时序 `ASOF JOIN` 与 `DISTINCT ON` {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **`LATERAL` 横向关联与自连接别名规则**：支持 `LEFT JOIN LATERAL (...) ON TRUE`（甚至可省略 `LATERAL` 关键字直接引用左表列）；注意**同表自连接必须显式为两侧指定不同表别名**，否则绑定器会报歧义错误。
- **时序 `ASOF [LEFT] JOIN`**：原生支持高频金融/物联网时序对齐，一步查找每条事件发生时刻之前最近的一条基准记录，免去低效范围连接 + 窗口去重。
- **分组 Top-1**：单表每组取最新/最高一条记录支持 `SELECT DISTINCT ON (category) ... ORDER BY category, score DESC`。
- **递归 CTE**：支持标准 `WITH RECURSIVE` 与 `AS MATERIALIZED` / `AS NOT MATERIALIZED` 物化控制。

```sql
-- 1. ASOF LEFT JOIN：为每笔交易匹配成交瞬间或之前最新的一条汇率报价
SELECT t.trade_id, t.currency, t.trade_ts, t.amount, fx.rate
FROM trades AS t
ASOF LEFT JOIN fx_rates AS fx
  ON t.currency = fx.currency AND t.trade_ts >= fx.quote_ts;

-- 2. 分组 Top-1：DISTINCT ON 取每个品类得分最高的商品
SELECT DISTINCT ON (category)
  category, sku, score
FROM product_metrics
ORDER BY category, score DESC, sku ASC;
```

---

## 3. `QUALIFY`、窗口 `IGNORE NULLS` 与 `fill()` 线性插值 {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **`QUALIFY` 一步过滤窗口结果**：分组 Top-N 无需嵌套子查询，直接在 `WHERE` / `GROUP BY` 后写 **`QUALIFY ROW_NUMBER() OVER (...) <= 3`**。
- **窗口 `IGNORE NULLS`、`EXCLUDE` 与原生线性插值 `fill()`**：`FIRST_VALUE` / `LAST_VALUE` / `LAG` / `LEAD` 原生支持 `IGNORE NULLS`，支持 `EXCLUDE` 帧排除，并提供原生窗口线性插值函数 **`fill(col) OVER (PARTITION BY ... ORDER BY ts)`**！

```sql
-- 1. QUALIFY 一步求每个品类销量最高的前 3 款商品
SELECT category, sku, units_sold
FROM product_metrics
QUALIFY ROW_NUMBER() OVER (PARTITION BY category ORDER BY units_sold DESC, sku ASC) <= 3;

-- 2. 窗口前向填充（IGNORE NULLS）与原生线性插值（fill）
SELECT
  ts, raw_temp,
  LAST_VALUE(raw_temp IGNORE NULLS) OVER (
    ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS locf_temp,
  fill(raw_temp) OVER (ORDER BY ts) AS linear_temp
FROM weather_series;
```

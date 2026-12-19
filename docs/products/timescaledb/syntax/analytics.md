# 聚合、分桶、关联与窗口函数

本页整理 TimescaleDB 在时序分桶插值（`time_bucket_gapfill`）、连续聚合可卷起 HyperLogLog 去重、**SkipScan** 最新状态查询（≥26× 加速）以及窗口计算中的专属高频写法。

## 1. `time_bucket_gapfill` 插值与可卷起 HLL {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **原生空桶补零与插值（`time_bucket_gapfill`）**：
  - 无需手写 `generate_series` 左连接，`time_bucket_gapfill('15 min', ts, timezone => 'Asia/Shanghai')` 原生生成连续时间桶，并支持在同一层 `SELECT` 直接配搭 **`locf(avg(val))`（前向填充）**、**`interpolate(avg(val))`（线性插值）** 与 `COALESCE(count(*), 0)`！
  - **两条必知约束**：
    1. **`WHERE` 子句必须同时提供明确的时间下界与上界**（或在函数参数显式传入 `start` 与 `finish`），否则引擎拒绝生成无穷序列并报错；
    2. 查询给定的自定义起止边界仅决定裁剪窗口，**不会改变时间桶自身的自然对齐原点**（如需偏移对齐起点请使用 `offset` / `origin` 参数）。
- **可卷起近似去重（Toolkit HyperLogLog）**：在连续聚合（Continuous Aggregates）物化视图中，使用 `timescaledb_toolkit` 的 **`hyperloglog(32768, user_id)`** 存储预聚合草图，查询侧通过 **`distinct_count(rollup(hll_sketch))`** 即可跨任意时间跨度无损二次合并 UV（单次即席查询亦可直接用 `approx_count_distinct(user_id)`）。

```sql
-- 1. 原生 time_bucket_gapfill + 计数补 0 + 前向填充 locf() + 线性插值 interpolate()
SELECT
  time_bucket_gapfill('15 minutes', ts) AS bucket,
  COALESCE(COUNT(*), 0) AS sample_cnt,
  COUNT(*) FILTER (WHERE status_code >= 500) AS err_cnt,
  locf(AVG(voltage)) AS voltage_locf,
  interpolate(AVG(temperature)) AS temp_interpolated
FROM sensor_readings
WHERE device_id = 42
  AND ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
GROUP BY bucket
ORDER BY bucket;

-- 2. 连续聚合物化视图中保存 HLL 草图并在查询侧任意时间粒度 rollup 上卷
SELECT
  time_bucket('1 day', bucket_1h) AS day_bucket,
  distinct_count(rollup(uv_sketch)) AS daily_approx_uv
FROM cagg_hourly_traffic
WHERE bucket_1h >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND bucket_1h <  TIMESTAMPTZ '2026-10-08 00:00:00Z'
GROUP BY day_bucket
ORDER BY day_bucket;
```

---

## 2. `DISTINCT ON` 与 SkipScan 最新状态查询（≥26× 加速） {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **SkipScan 加速原理**：物联网与监控场景最高频的查询之一是“获取每台设备最新的一条心跳/读数”。在原生 PostgreSQL 中，对大表跑 `SELECT DISTINCT ON (device_id) ... ORDER BY device_id, ts DESC` 往往会顺序扫过每个设备名下的成千上万条历史索引项；而 TimescaleDB 在 B-tree `(device_id, ts DESC)` 索引之上实现了专用的 **`Custom Scan (SkipScan)`** 算子，每拿到一台设备的最新 1 行后直接在 B-tree 上跳跃定位到下一个不同 `device_id`，实测比常规索引全扫快 **26 倍以上**！
- **通用关联与递归**：超表与普通 PostgreSQL 维度表可直接 `JOIN`、`LEFT JOIN LATERAL (...) ON TRUE` 以及 `WITH RECURSIVE`（详见 [PostgreSQL 关联与递归 CTE](/products/postgresql/syntax/analytics#joins)）。

```sql
-- 必备复合索引：CREATE INDEX idx_sensor_device_ts ON sensor_readings (device_id, ts DESC);
-- 命中 Custom Scan (SkipScan) 极速取所有活跃设备的最新读数
SELECT DISTINCT ON (device_id)
  device_id, ts, temperature, voltage
FROM sensor_readings
WHERE ts >= now() - INTERVAL '24 hours'
ORDER BY device_id, ts DESC;
```

---

## 3. 窗口函数、分组 Top-N 与时序前向填充 {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **完整继承 PostgreSQL 窗口能力**：支持 `ROW_NUMBER()`、`LAG`/`LEAD`、滑动窗口帧（`ROWS` / `RANGE`），同样适用 `LAST_VALUE` 默认帧陷阱提醒（详见 [PostgreSQL 窗口函数](/products/postgresql/syntax/analytics#window)）。
- **分组 Top-N 与前向填充选择**：
  - 每台设备仅取最新 1 条优先用 `DISTINCT ON` 触发 `SkipScan`；
  - 每台设备取最新 `K` 条（`K > 1`）或按指标值排名取 Top-N，先用时间窗裁剪 Chunk，再套 `ROW_NUMBER() OVER (PARTITION BY device_id ORDER BY ...)`；
  - 规则时间桶上的前向填充优先用 `time_bucket_gapfill` + `locf()`，无需手写两层窗口分段。

```sql
-- 在 24 小时时间窗内求每台设备温度最高的 3 条异常记录
WITH ranked AS (
  SELECT
    device_id, ts, temperature,
    ROW_NUMBER() OVER (PARTITION BY device_id ORDER BY temperature DESC, ts DESC) AS rn
  FROM sensor_readings
  WHERE ts >= now() - INTERVAL '24 hours'
)
SELECT device_id, ts, temperature
FROM ranked
WHERE rn <= 3
ORDER BY device_id, rn;
```

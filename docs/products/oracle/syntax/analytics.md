# 聚合、分桶、关联与窗口函数

本页整理 Oracle Database（19c / 21c / 23ai / 26ai）在条件聚合、可物化卷起 HLL 去重、`WIDTH_BUCKET` 与时间轴补零、层级遍历以及 `KEEP` / 26ai `QUALIFY` 窗口计算中的高频标准写法。

## 1. 条件聚合、可卷起 HLL 去重与 `WIDTH_BUCKET` 分桶 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合**：传统版本使用 `COUNT(CASE WHEN cond THEN 1 END)`；**Oracle 23.26.1+ 已支持标准 `FILTER (WHERE ...)` 子句**（注意 `FILTER` 内**不允许包含子查询**）。
- **可物化卷起的近似去重**：除单次查询 `APPROX_COUNT_DISTINCT(col)` 外，Oracle 提供 **`APPROX_COUNT_DISTINCT_DETAIL` + `TO_APPROX_COUNT_DISTINCT` + `APPROX_COUNT_DISTINCT_AGG`** 三件套——可先按“天+维度”把 HLL 二进制草图存入物化视图，上层再按周/月任意上卷合并 UV 而无需重扫明细表！
- **分桶与空桶补零**：数值等宽分桶原生提供 `WIDTH_BUCKET(expr, min_val, max_val, num_buckets)`（左闭右开，低于下界返 `0`，高于等于上界返 `num_buckets + 1`）；时间轴空桶补零常用 `CONNECT BY LEVEL <= N` 生成连续刻度后 `LEFT JOIN`：

```sql
-- 利用 CONNECT BY LEVEL 生成 24 个 15 分钟刻度轴 + HLL 近似去重
WITH spine AS (
  SELECT TIMESTAMP '2026-10-01 00:00:00' + NUMTODSINTERVAL((LEVEL - 1) * 15, 'MINUTE') AS bucket
  FROM dual
  CONNECT BY LEVEL <= 24
),
agg AS (
  SELECT
    TIMESTAMP '2026-10-01 00:00:00' +
      NUMTODSINTERVAL(FLOOR(( EXTRACT(HOUR FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) * 60
                            + EXTRACT(MINUTE FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) ) / 15) * 15, 'MINUTE') AS bucket,
    COUNT(*) AS total_cnt,
    SUM(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) AS err_cnt,
    APPROX_COUNT_DISTINCT(user_id) AS approx_uv
  FROM access_logs
  WHERE created_at >= TIMESTAMP '2026-10-01 00:00:00'
    AND created_at <  TIMESTAMP '2026-10-01 06:00:00'
  GROUP BY
    TIMESTAMP '2026-10-01 00:00:00' +
      NUMTODSINTERVAL(FLOOR(( EXTRACT(HOUR FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) * 60
                            + EXTRACT(MINUTE FROM (created_at - TIMESTAMP '2026-10-01 00:00:00')) ) / 15) * 15, 'MINUTE')
)
SELECT s.bucket, NVL(a.total_cnt, 0) AS total_cnt, NVL(a.err_cnt, 0) AS err_cnt, NVL(a.approx_uv, 0) AS approx_uv
FROM spine s
LEFT JOIN agg a ON s.bucket = a.bucket
ORDER BY s.bucket;
```

---

## 2. `APPLY`/`LATERAL` 与 `CONNECT BY NOCYCLE` 层级遍历 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **横向关联**：Oracle 12c+ 同时支持标准 `LATERAL (...)` 以及 `CROSS APPLY` / `OUTER APPLY`。
- **递归层级遍历**：
  - 既支持标准递归 CTE（注意**不写 `RECURSIVE` 关键字**，直接写 `WITH tree (id, parent_id, lvl) AS (...) CYCLE id SET is_cycle TO 'Y' DEFAULT 'N'`）；
  - 也提供极简专有语法 `START WITH ... CONNECT BY NOCYCLE PRIOR id = parent_id`，搭配 `SYS_CONNECT_BY_PATH(name, '/')` 一行输出完整面包屑路径。

```sql
-- CONNECT BY NOCYCLE 防环层级遍历
SELECT id, parent_id, LEVEL AS depth,
       SYS_CONNECT_BY_PATH(dept_name, '/') AS full_path,
       CONNECT_BY_ISCYCLE AS has_cycle
FROM departments
START WITH parent_id IS NULL
CONNECT BY NOCYCLE PRIOR id = parent_id;
```

---

## 3. `KEEP` 聚合、26ai `QUALIFY` 与 `IGNORE NULLS` {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **分组 Top-N 与 `KEEP (DENSE_RANK FIRST)`**：**Oracle AI Database 26ai 起正式支持 `QUALIFY` 子句**（19c / 23ai 使用子查询 + `ROW_NUMBER()`）；仅取每组最新单值时用 `MAX(val) KEEP (DENSE_RANK FIRST ORDER BY ts DESC)` 性能极佳且免子查询。
- **前向填充（LOCF）**：窗口函数原生支持 **`IGNORE NULLS`**（如 `LAST_VALUE(val IGNORE NULLS) OVER (...)`）。

```sql
-- KEEP (DENSE_RANK FIRST) 单趟聚合直接取每台设备的最新上报状态与对应时间
SELECT
  device_id,
  MAX(reported_at) AS latest_time,
  MAX(status_code) KEEP (DENSE_RANK FIRST ORDER BY reported_at DESC, event_id DESC) AS latest_status
FROM device_events
GROUP BY device_id;
```

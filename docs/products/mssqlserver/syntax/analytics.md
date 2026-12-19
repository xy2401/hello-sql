# 聚合、分桶、关联与窗口函数

本页整理 SQL Server（2019 / 2022 / 2025）在近似去重、`DATE_BUCKET` 与 `GENERATE_SERIES` 分桶补零、`APPLY` 横向关联、递归限深以及窗口 `IGNORE NULLS` 中的高频标准写法。

## 1. 条件聚合、HLL 去重与 `DATE_BUCKET` 分桶 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合与近似去重**：不支持 `FILTER (WHERE ...)`，使用 `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`；高基数去重在 SQL Server 2019+ 原生提供低内存 HyperLogLog 函数 **`APPROX_COUNT_DISTINCT(col)`**。
- **`DATE_BUCKET` 时间分桶与类型陷阱（SQL Server 2022+）**：
  - `DATE_BUCKET(MINUTE, 15, CreatedAt)` 原生支持任意固定步长对齐，默认对齐原点为 `1900-01-01 00:00:00.000`（星期一，因此按周分桶默认以周一为起点）。
  - **空桶补零**：2022+ 可用 `GENERATE_SERIES(0, 23)` 配合 `DATEADD` 生成刻度轴后 `LEFT JOIN`；旧版使用递归 CTE 并配 `OPTION (MAXRECURSION 0)`。

::: warning `DATE_BUCKET` 字符串字面量陷阱
第 3 个时间参数（及可选的第 4 个 `origin` 参数）**严禁直接传入字符串字面量**（如 `'2026-10-01'` 会直接报参数类型错误），必须传强类型列或显式 `CAST('2026-10-01' AS datetime2)`！
:::

```sql
-- SQL Server 2022+：GENERATE_SERIES 时间轴 + DATE_BUCKET + APPROX_COUNT_DISTINCT
DECLARE @Start datetime2(0) = CAST('2026-10-01T00:00:00' AS datetime2(0));
DECLARE @End   datetime2(0) = CAST('2026-10-01T06:00:00' AS datetime2(0));

WITH Spine AS (
  SELECT DATEADD(MINUTE, value * 15, @Start) AS Bucket
  FROM GENERATE_SERIES(0, 23)
),
Agg AS (
  SELECT
    DATE_BUCKET(MINUTE, 15, CreatedAt, @Start) AS Bucket,
    COUNT_BIG(*) AS TotalReq,
    SUM(CASE WHEN HttpStatus >= 500 THEN 1 ELSE 0 END) AS ErrReq,
    APPROX_COUNT_DISTINCT(UserId) AS ApproxUv
  FROM dbo.ApiLogs
  WHERE CreatedAt >= @Start AND CreatedAt < @End
  GROUP BY DATE_BUCKET(MINUTE, 15, CreatedAt, @Start)
)
SELECT
  s.Bucket,
  COALESCE(a.TotalReq, 0) AS TotalReq,
  COALESCE(a.ErrReq, 0) AS ErrReq,
  COALESCE(a.ApproxUv, 0) AS ApproxUv
FROM Spine AS s
LEFT JOIN Agg AS a ON s.Bucket = a.Bucket
ORDER BY s.Bucket;
```

---

## 2. `APPLY` 横向关联与递归限深红线 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **`CROSS APPLY` / `OUTER APPLY`**：等价于标准 SQL 的 `INNER / LEFT JOIN LATERAL`。当父表筛选后行数较少、且子表在关联键+排序键上有复合索引时，`OUTER APPLY (SELECT TOP (3) ...)` 往往比全表窗口函数更快。
- **递归 CTE 两大红线**：
  1. T-SQL 中**绝对不能写 `RECURSIVE` 关键字**（直接写 `WITH CteName AS (...)` 即可）；
  2. **默认最大递归深度为 100 层**，一旦第 101 层仍有数据会直接报错终止整个查询！确认无环且层级更深时须在句末加 `OPTION (MAXRECURSION 500)`（`0` 为不限深，务必配合路径防环条件）。

```sql
-- OUTER APPLY 为每位 VIP 客户取最新 3 笔订单
SELECT c.CustomerId, c.Name, o.OrderId, o.CreatedAt, o.TotalAmount
FROM dbo.Customers AS c
OUTER APPLY (
  SELECT TOP (3) OrderId, CreatedAt, TotalAmount
  FROM dbo.Orders
  WHERE CustomerId = c.CustomerId
  ORDER BY CreatedAt DESC, OrderId DESC
) AS o
WHERE c.Tier = N'VIP';
```

---

## 3. 窗口帧边界与 2022+ `IGNORE NULLS` {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **`RANGE` 帧限制**：`RANGE` 窗口帧在 T-SQL 中**仅支持 `UNBOUNDED` 与 `CURRENT ROW`**，不支持数值或时间区间偏移。
- **SQL Server 2022+ `IGNORE NULLS`**：在 `FIRST_VALUE`、`LAST_VALUE`、`LEAD`、`LAG` 中原生支持 **`IGNORE NULLS`**（注意用 `LAST_VALUE` 时仍需显式指定帧或改写为 `FIRST_VALUE` 倒序，否则默认 `RANGE ... CURRENT ROW` 限制下行为受限）。

```sql
-- SQL Server 2022+：利用 IGNORE NULLS 做传感器读数前向填充（LOCF）
SELECT
  SampleTime, RawReading,
  LAST_VALUE(RawReading) IGNORE NULLS OVER (
    PARTITION BY DeviceId
    ORDER BY SampleTime
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS FilledReading
FROM dbo.SensorStream;
```

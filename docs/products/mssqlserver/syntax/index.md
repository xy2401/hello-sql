# SQL Server (T-SQL) 常用查询与调优语法

本页汇总 Microsoft SQL Server（重点覆盖 SQL Server 2019、2022 与 2025 17.x 新特性）在 T-SQL 日常筛选分页、分桶去重、`APPLY` 与递归控制、并发安全 `MERGE`、原生 `json` 索引及逻辑读调优中的标准模式（跨库对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测 `logical reads` 与执行计划见 [示例数据操作](../sample-data-ops)）。

## 1. 筛选、空值排序、排序规则与 `OR` 游标分页 {#pagination}

- **`NULL` 位置与安全相等**：T-SQL 默认 **`ASC` 置顶、`DESC` 置底**，**不支持 `NULLS FIRST / LAST`**；升序把 `NULL` 置底须写 `ORDER BY CASE WHEN col IS NULL THEN 1 ELSE 0 END, col`。**SQL Server 2022+** 原生支持 `IS NOT DISTINCT FROM`（旧版需写 `(a = b OR (a IS NULL AND b IS NULL))` 或 `EXISTS (SELECT a INTERSECT SELECT b)`）。
- **默认大小写**：常见默认排序规则 `SQL_Latin1_General_CP1_CI_AS` 或 `Chinese_PRC_CI_AS` 为**不区分大小写、区分重音**；单次查询临时区分大小写可加 `COLLATE Chinese_PRC_CS_AS`。
- **分页与复合游标展开**：偏移分页必须伴随 `ORDER BY`，写作 `OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY`。T-SQL **不支持 `(ts, id) < (@ts, @id)` 行值构造器比较**，深翻页须展开为 `OR` 分支——现代 SQL Server 优化器在配套复合索引上会将其编译为高效的多区间 `Index Seek`：

```sql
-- 复合索引：CREATE INDEX IX_Orders_Cursor ON dbo.Orders (Status, CreatedAt DESC, OrderId DESC);
SELECT OrderId, OrderNo, TotalAmount, CreatedAt
FROM dbo.Orders
WHERE Status = N'PAID'
  AND (CreatedAt < @LastCreatedAt OR (CreatedAt = @LastCreatedAt AND OrderId < @LastOrderId))
ORDER BY CreatedAt DESC, OrderId DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

---

## 2. 条件聚合、HLL 去重与 `DATE_BUCKET` 分桶 {#aggregation}

- **条件聚合与近似去重**：不支持 `FILTER (WHERE ...)`，使用 `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`；高基数去重在 SQL Server 2019+ 原生提供低内存 HyperLogLog 函数 **`APPROX_COUNT_DISTINCT(col)`**。
- **`DATE_BUCKET` 时间分桶与踩坑红线（SQL Server 2022+）**：
  - `DATE_BUCKET(MINUTE, 15, CreatedAt)` 原生支持任意固定步长对齐，默认对齐原点为 `1900-01-01 00:00:00.000`（星期一，因此按周分桶默认以周一为起点）。
  - **类型陷阱**：第 3 个时间参数（及可选的第 4 个 `origin` 参数）**严禁直接传入字符串字面量**（如 `'2026-10-01'` 会直接报参数类型错误），必须传强类型列或显式 `CAST('2026-10-01' AS datetime2)`！
- **空桶补零**：2022+ 可用 `GENERATE_SERIES(0, 23)` 配合 `DATEADD` 生成刻度轴后 `LEFT JOIN`；旧版使用递归 CTE 并配 `OPTION (MAXRECURSION 0)`。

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

## 3. `APPLY` 横向关联、递归限深与窗口 `IGNORE NULLS` {#joins-window}

- **`CROSS APPLY` / `OUTER APPLY`**：等价于标准 SQL 的 `INNER / LEFT JOIN LATERAL`。当父表筛选后行数较少、且子表在关联键+排序键上有复合索引时，`OUTER APPLY (SELECT TOP (3) ...)` 往往比全表窗口函数更快。
- **递归 CTE 两大红线**：
  1. T-SQL 中**绝对不能写 `RECURSIVE` 关键字**（直接写 `WITH CteName AS (...)` 即可）；
  2. **默认最大递归深度为 100 层**，一旦第 101 层仍有数据会直接报错终止整个查询！确认无环且层级更深时须在句末加 `OPTION (MAXRECURSION 500)`（`0` 为不限深，务必配合路径防环条件）。
- **窗口函数与 `IGNORE NULLS`**：
  - `RANGE` 窗口帧在 T-SQL 中**仅支持 `UNBOUNDED` 与 `CURRENT ROW`**，不支持数值或时间区间偏移；
  - **SQL Server 2022+** 在 `FIRST_VALUE`、`LAST_VALUE`、`LEAD`、`LAG` 中原生支持 **`IGNORE NULLS`**（注意用 `LAST_VALUE` 时仍需显式指定帧或改写为 `FIRST_VALUE` 倒序，否则默认 `RANGE ... CURRENT ROW` 限制下行为受限）。

```sql
-- 1. OUTER APPLY 为每位 VIP 客户取最新 3 笔订单
SELECT c.CustomerId, c.Name, o.OrderId, o.CreatedAt, o.TotalAmount
FROM dbo.Customers AS c
OUTER APPLY (
  SELECT TOP (3) OrderId, CreatedAt, TotalAmount
  FROM dbo.Orders
  WHERE CustomerId = c.CustomerId
  ORDER BY CreatedAt DESC, OrderId DESC
) AS o
WHERE c.Tier = N'VIP';

-- 2. SQL Server 2022+：利用 IGNORE NULLS 做传感器读数前向填充（LOCF）
SELECT
  SampleTime, RawReading,
  LAST_VALUE(RawReading) IGNORE NULLS OVER (
    PARTITION BY DeviceId
    ORDER BY SampleTime
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS FilledReading
FROM dbo.SensorStream;
```

---

## 4. 原生 `json` 索引、并发安全 `MERGE` 与全文检索 {#json-upsert-fts}

- **JSON 展开与 SQL Server 2025 原生 `json` 索引**：
  - 标量提取用 `JSON_VALUE(col, '$.a')`；保留空数组父行的展开写法为 `OUTER APPLY OPENJSON(col, '$.items') WITH (...)`；同元素多条件匹配用 `CROSS APPLY OPENJSON(...) WITH (...) WHERE ...`。
  - **SQL Server 2025（17.x）重大升级**：新增原生二进制 **`json` 数据类型**、原地局部修改方法 **`col.modify('$.quota', 100)`** 以及 **`CREATE JSON INDEX idx ON dbo.T(JsonCol) FOR ('$.items')`**（要求基表具有聚集主键），直接加速 `JSON_VALUE` 与 `JSON_CONTAINS`。
- **高并发 `MERGE` 必加 `WITH (HOLDLOCK)` 与 `OUTPUT`**：
  - 裸写 `MERGE INTO dbo.T` 在默认 `READ COMMITTED` 隔离级别下存在经典竞态漏洞：两个并发会话同时判定 `NOT MATCHED` 后双双执行 `INSERT`，引发主键冲突报错！**单键或小批次并发 Upsert 必须在目标表后显式加锁提示 `WITH (HOLDLOCK)`（或 `UPDLOCK, SERIALIZABLE`）**。
  - 利用 `OUTPUT $action, INSERTED.*, DELETED.*` 原子返回本次实际执行了 `'INSERT'` 还是 `'UPDATE'` 及变更前后值。
- **正则与全文检索约束**：
  - **SQL Server 2025 原生 `REGEXP_LIKE(col, pattern)` 默认始终区分大小写**（不跟随列 `CI` 排序规则，需不区分大小写须显式传第 3 参数 `'i'`）。
  - Full-Text Search 要求基表**必须有单列、非空、唯一的 `KEY INDEX`**，每张表**最多只能建 1 个全文索引**，索引由后台进程异步填充（刚提交的事务不一定立即可搜），且 `CONTAINS` 只支持前缀通配 `'abc*'` 而不支持前导通配 `'*abc'`。

```sql
-- 高并发安全的幂等 Upsert + OUTPUT 返回动作与最新行
MERGE INTO dbo.DailyMetrics WITH (HOLDLOCK) AS tgt
USING (VALUES (CAST('2026-10-01' AS date), N'checkout', 1)) AS src (MetricDate, ServiceName, DeltaCount)
ON tgt.MetricDate = src.MetricDate AND tgt.ServiceName = src.ServiceName
WHEN MATCHED THEN
  UPDATE SET
    RequestCount = tgt.RequestCount + src.DeltaCount,
    UpdatedAt = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
  INSERT (MetricDate, ServiceName, RequestCount, UpdatedAt)
  VALUES (src.MetricDate, src.ServiceName, src.DeltaCount, SYSUTCDATETIME())
OUTPUT $action AS MergeAction, INSERTED.MetricDate, INSERTED.ServiceName, INSERTED.RequestCount;
```

---

## 5. 执行计划黄金命令与 `logical reads` 调优 {#explain}

- **静态预估 vs 实际执行命令**：
  - 仅看预估计划（**开启后不会真实执行后续 SQL**）：`SET SHOWPLAN_XML ON;`（用完立刻 `SET SHOWPLAN_XML OFF;`）。
  - 实际执行剖析黄金组合：`SET STATISTICS IO, TIME ON;` 搭配 `SET STATISTICS XML ON;`（或在 SSMS / Azure Data Studio 开启“包含实际执行计划”）。
- **核心诊断指标**：
  1. **盯紧 `logical reads`（逻辑读 8KB 数据页数）**：毫秒耗时易受缓存冷热和 CPU 抖动干扰，而将逻辑读从 50,000 页降到 15 页是实打实的算法级优化。
  2. 检查算子：确认走 `Index Seek` 而非大表 `Clustered Index Scan`；关注高频 **Key Lookup（键查找回表）**——可通过在非聚集索引上 `INCLUDE (col1, col2)` 构建覆盖索引彻底消除。
  3. 核对估算行数（Estimated Number of Rows）与实际行数偏差：严重低估会导致优化器选错 Nested Loops 并在 Sort / Hash Match 阶段触发 **TempDB Spill（落盘告警）**；严重高估则会申请超大 Memory Grant 阻塞并发查询。

```sql
SET STATISTICS IO, TIME ON;
SET STATISTICS XML ON;

SELECT TOP (20) OrderId, TotalAmount
FROM dbo.Orders
WHERE Status = N'PAID' AND CreatedAt >= '2026-10-01T00:00:00'
ORDER BY CreatedAt DESC;

-- 剖析结束务必关闭会话级 XML 开关！
SET STATISTICS XML OFF;
SET STATISTICS IO, TIME OFF;
```

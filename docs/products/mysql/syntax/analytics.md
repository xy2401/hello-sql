# 聚合、分桶、关联与窗口函数

本页整理 MySQL 8.0 / 8.4 LTS 在条件聚合、时间分桶补零、关联陷阱、递归 CTE 锚点扩宽以及窗口 Top-N 计算中的高频标准写法。

## 1. 条件聚合与时间分桶补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合与近似去重**：MySQL **不支持 `FILTER (WHERE ...)`**，也不提供内置 HyperLogLog 近似去重函数；条件计数统一写 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)`（或 `COUNT(IF(cond, 1, NULL))`）。
- **时间分桶与空桶补零**：固定步长（如 15 分钟 = 900 秒）分桶常用 `FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(ts) / 900) * 900)`；无数据时段补零通过 `WITH RECURSIVE` 递归 CTE 生成连续时间轴后 `LEFT JOIN` 聚合结果。

```sql
-- 递归 CTE 生成连续 15 分钟时间轴 + 条件聚合统计
WITH RECURSIVE time_spine AS (
  SELECT TIMESTAMP('2026-10-01 00:00:00') AS bucket
  UNION ALL
  SELECT bucket + INTERVAL 15 MINUTE
  FROM time_spine
  WHERE bucket < TIMESTAMP('2026-10-01 05:45:00')
),
agg AS (
  SELECT
    FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(created_at) / 900) * 900) AS bucket,
    COUNT(*) AS total_cnt,
    SUM(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) AS err_cnt
  FROM gateway_logs
  WHERE created_at >= '2026-10-01 00:00:00'
    AND created_at <  '2026-10-01 06:00:00'
  GROUP BY bucket
)
SELECT
  s.bucket,
  COALESCE(a.total_cnt, 0) AS total_cnt,
  COALESCE(a.err_cnt, 0) AS err_cnt
FROM time_spine AS s
LEFT JOIN agg AS a ON s.bucket = a.bucket
ORDER BY s.bucket;
```

---

## 2. 关联陷阱、`LATERAL` 与递归 CTE 锚点扩宽 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **`FULL OUTER JOIN` 模拟**：MySQL 不支持 `FULL OUTER JOIN`，需用 `A LEFT JOIN B ... UNION ALL SELECT ... FROM B LEFT JOIN A WHERE A.id IS NULL` 模拟。
- **`LEFT JOIN` 退化陷阱**：在 `LEFT JOIN` 查询中，若把右表非空条件写在 `WHERE b.status = 'OK'`（而非 `ON` 子句内），优化器会将其**直接退化简化为 `INNER JOIN`**，导致未关联的左表行全部丢失。
- **`LATERAL` 与 CTE 控制**：8.0.14+ 支持 `LEFT JOIN LATERAL (...) AS sub ON TRUE`；CTE 物化与内联可通过优化器提示 `/*+ MERGE(cte_name) */` 或 `/*+ NO_MERGE(cte_name) */` 控制。

::: warning 递归 CTE 锚点类型截断红线
递归 CTE 的列宽度完全由锚点（第一个 `SELECT`）决定！拼接路径字符串时，**必须在锚点显式 `CAST('/root' AS CHAR(1024))` 扩宽长度**，否则递归层会报 `Data too long` 或静默截断。
:::

```sql
-- 递归展开分类路径：锚点必须显式 CAST 扩宽字符串容量，并用 LOCATE 防环
WITH RECURSIVE tree AS (
  SELECT id, parent_id, name, 1 AS depth,
         CAST(CONCAT('/', id, '/') AS CHAR(1024)) AS id_path
  FROM categories
  WHERE parent_id IS NULL
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.depth + 1,
         CONCAT(t.id_path, c.id, '/')
  FROM categories AS c
  INNER JOIN tree AS t ON c.parent_id = t.id
  WHERE t.depth < 15 AND LOCATE(CONCAT('/', c.id, '/'), t.id_path) = 0
)
SELECT id, name, depth, id_path FROM tree;
```

---

## 3. 分组 Top-N 与窗口函数边界 {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **分组 Top-N**：MySQL **不支持 `QUALIFY` 与 `IGNORE NULLS`**，标准写法为派生表 + `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`。
- **窗口帧陷阱**：带 `ORDER BY` 的 `LAST_VALUE` 默认帧为 `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`，如需取整组末值务必显式声明 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`。

```sql
-- 分组 Top-3 标准派生表写法
SELECT category_id, product_id, sales_amount
FROM (
  SELECT
    category_id, product_id, sales_amount,
    ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY sales_amount DESC, product_id ASC) AS rn
  FROM product_sales
) AS ranked
WHERE rn <= 3;
```

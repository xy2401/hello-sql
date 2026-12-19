# 聚合、分桶、关联与窗口函数

本页整理 MariaDB 10.5 ～ 11.8 LTS 在条件聚合、内置虚拟序列引擎补零、关联派生表下推、递归 CTE 以及窗口 Top-N 计算中的高频标准写法。

## 1. 条件聚合与虚拟序列引擎补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合与近似去重**：不支持 `FILTER (WHERE ...)`，使用 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)` 或 `COUNT(IF(cond, 1, NULL))`；无内置 HLL 近似去重函数。
- **序列引擎与空桶补零**：除标准 `WITH RECURSIVE` 递归 CTE 外，MariaDB 内置了超轻量的内存虚拟序列引擎 **`seq_1_to_N`**（无需建表即可按步长生成时间轴刻度），补零写法比递归 CTE 更简洁：

```sql
-- 利用 MariaDB 内置虚拟序列表 seq_0_to_23 生成 6 小时内每 15 分钟刻度轴并补零
SELECT
  TIMESTAMP('2026-10-01 00:00:00') + INTERVAL (s.seq * 15) MINUTE AS bucket,
  COALESCE(a.total_cnt, 0) AS total_cnt,
  COALESCE(a.err_cnt, 0) AS err_cnt
FROM seq_0_to_23 AS s
LEFT JOIN (
  SELECT
    FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(created_at) / 900) * 900) AS bucket,
    COUNT(*) AS total_cnt,
    SUM(CASE WHEN http_status >= 500 THEN 1 ELSE 0 END) AS err_cnt
  FROM access_logs
  WHERE created_at >= '2026-10-01 00:00:00'
    AND created_at <  '2026-10-01 06:00:00'
  GROUP BY bucket
) AS a ON a.bucket = TIMESTAMP('2026-10-01 00:00:00') + INTERVAL (s.seq * 15) MINUTE
ORDER BY bucket;
```

---

## 2. 关联下推与递归 CTE 锚点扩宽 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **横向派生表与 `FULL JOIN` 限制**：MariaDB 不直接支持 `FULL OUTER JOIN` 和显式 `LATERAL` 关键字，但优化器支持向关联派生表自动做条件物化/下推；每父行取前 `K` 条最稳妥的跨版本写法是窗口函数 `ROW_NUMBER() OVER (PARTITION BY ...)` 派生表过滤。
- **递归 CTE 锚点扩宽**：与 MySQL 相同，必须写 `WITH RECURSIVE`，且在锚点 `SELECT` 中拼接路径列时必须显式 `CAST(... AS CHAR(1024))` 防止后续层级字符串截断。

```sql
-- 递归展开层级路径：锚点显式 CAST 扩宽容量并防环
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

## 3. 窗口函数与分组 Top-N {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **窗口帧支持边界**：支持 `ROWS` 与 `RANGE` 帧（不支持 `GROUPS`、`QUALIFY` 与 `IGNORE NULLS`）；使用 `LAST_VALUE` 时务必显式指定 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`。
- **分组 Top-N**：标准写法为派生表 + `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`：

```sql
-- 分组 Top-3 标准窗口派生表写法
SELECT category_id, product_id, sales_amount
FROM (
  SELECT
    category_id, product_id, sales_amount,
    ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY sales_amount DESC, product_id ASC) AS rn
  FROM product_sales
) AS ranked
WHERE rn <= 3;
```

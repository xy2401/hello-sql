# 聚合、分桶、关联与窗口函数

本页整理 TiDB 8.5 LTS 在 Coprocessor 分布式下推聚合、TiFlash MPP 高基数去重、物理 Join 算子 Hint、递归 CTE 以及窗口 Top-N 中的高频写法。

## 1. Coprocessor 下推聚合、去重与时间分桶补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合与下推（Pushdown）**：不支持 `FILTER (WHERE ...)`，使用 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)`；确保 `WHERE` 与聚合表达式属于支持下推到 `cop[tikv]` / `cop[tiflash]` 的内置函数清单，避免全量原表数据拉回 `root`（TiDB Server 节点）聚合。
- **高基数去重**：小规模用 `COUNT(DISTINCT col)`；超大数据集在开启 TiFlash 列存副本与 MPP 模式后，优化器会自动采用多阶段分布式 Shuffle Hash Aggregation。
- **时间分桶与空桶补零**：利用 `FLOOR(UNIX_TIMESTAMP(ts) / 900) * 900` 对齐 15 分钟刻度，配合 `WITH RECURSIVE` 生成连续时间轴 `LEFT JOIN` 补 0：

```sql
WITH RECURSIVE buckets AS (
  SELECT CAST('2026-10-01 00:00:00' AS DATETIME) AS bucket
  UNION ALL
  SELECT TIMESTAMPADD(MINUTE, 15, bucket)
  FROM buckets
  WHERE bucket < '2026-10-01 01:45:00'
)
SELECT
  b.bucket,
  COALESCE(COUNT(l.id), 0) AS total_requests,
  COALESCE(SUM(CASE WHEN l.http_status >= 500 THEN 1 ELSE 0 END), 0) AS error_5xx
FROM buckets AS b
LEFT JOIN api_logs AS l
  ON l.created_at >= b.bucket
 AND l.created_at < TIMESTAMPADD(MINUTE, 15, b.bucket)
GROUP BY b.bucket
ORDER BY b.bucket;
```

---

## 2. 分布式 Join 算子选择与递归 CTE {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **语法边界**：不支持 `FULL OUTER JOIN` 与 `LATERAL` 派生表（每组取前 N 条统一改用窗口函数 `ROW_NUMBER()` 派生表）。
- **三类核心物理关联算子**：
  - **`HashJoin`**：吞吐高，适合中小表关联大表；
  - **`IndexJoin` / `IndexHashJoin`**（可通过 `/*+ INL_JOIN(inner_tbl) */` 引导）：适合驱动表结果集小且内表关联键有索引的点查扩展；
  - **`MergeJoin`**：适合两侧均按关联键有序的场景。
- **递归 CTE 防环**：TiDB 5.1+ 支持标准 `WITH RECURSIVE`（不支持 `CYCLE` 子句，需在 `WHERE` 中结合 `LOCATE` 路径串与深度上限防死循环，受系统变量 `cte_max_recursion_depth` 保护）。

```sql
-- 1. 驱动表结果集小时使用 INL_JOIN 引导 IndexJoin
SELECT /*+ INL_JOIN(o) */ c.id, c.name, o.order_no, o.total_cents
FROM customers AS c
INNER JOIN orders AS o ON o.customer_id = c.id
WHERE c.tier = 'VIP' AND o.status = 'PAID';

-- 2. 带路径串防环与深度上限的递归 CTE
WITH RECURSIVE org_tree AS (
  SELECT id, parent_id, name, 1 AS depth, CONCAT('/', id, '/') AS path
  FROM departments
  WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id, d.parent_id, d.name, t.depth + 1, CONCAT(t.path, d.id, '/')
  FROM departments AS d
  INNER JOIN org_tree AS t ON d.parent_id = t.id
  WHERE t.depth < 20
    AND LOCATE(CONCAT('/', d.id, '/'), t.path) = 0
)
SELECT id, name, depth
FROM org_tree;
```

---

## 3. 窗口函数与分组 Top-N {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **支持范围**：完整支持 `ROW_NUMBER()`、`RANK()`、`LEAD`/`LAG` 与 `ROWS`/`RANGE` 窗口帧（不支持 `QUALIFY` 与 `IGNORE NULLS`）。
- **分组 Top-N 标准写法**：通过内层窗口函数生成组内序号，外层过滤 `WHERE rn <= K`：

```sql
SELECT category, sku, product_name, revenue_cents, rn
FROM (
  SELECT
    category, sku, product_name, revenue_cents,
    ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue_cents DESC, sku ASC) AS rn
  FROM product_sales
) AS ranked
WHERE rn <= 2
ORDER BY category, rn;
```

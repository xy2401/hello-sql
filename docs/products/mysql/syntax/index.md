# MySQL 8.4 常用查询与调优语法

本页围绕 MySQL 8.0 / 8.4 LTS（InnoDB 引擎）在日常业务查询、复杂聚合、JSON 多值索引、高并发 Upsert 与执行计划排查中的标准写法和隐蔽陷阱展开（容器实测结果与 `EXPLAIN ANALYZE` 见 [示例数据操作](../sample-data-ops)，与 MariaDB 的语法分叉另见 [MariaDB 常用查询语法](/products/mariadb/syntax/)，横向对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)）。

## 1. 筛选、空值排序、排序规则与深分页 {#pagination}

- **`NULL` 默认位置与模拟 `NULLS LAST`**：MySQL 认为 `NULL` 最小，**`ASC` 默认置顶、`DESC` 默认置底**，且**不支持 `NULLS FIRST / LAST` 语法**；升序时需将空值排到末尾可写 `ORDER BY (col IS NULL) ASC, col ASC`（注意表达式排序可能阻断利用索引消除 filesort）。
- **大小写、重音与安全相等**：8.0+ 默认字符集排序规则为 `utf8mb4_0900_ai_ci`，不仅**不区分大小写（`ci`），连重音符号也不区分（`ai`）**；精确区分大小写须建表或列级指定 `utf8mb4_0900_as_cs` / `utf8mb4_bin`。`NULL` 安全相等操作符为 `<=>`（例如 `a <=> b` 在两侧均为 `NULL` 时返回 `1`）。
- **深分页行值游标**：`LIMIT 20 OFFSET 100000` 会让 InnoDB 扫描并回表/丢弃前 10 万行；深翻页应使用复合索引最左前缀匹配的行值比较 `(created_at, id) < (?, ?)`（或延迟关联先在二级索引子查询取主键 `id` 再回表 `JOIN`）。

```sql
-- 1. 游标深分页（依赖复合索引 idx_status_created_id (status, created_at DESC, id DESC)）
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
  AND (created_at, id) < ('2026-10-01 12:00:00', 10482)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- 2. 必须支持任意跳页码时的“延迟关联”优化（子查询仅扫二级覆盖索引，只对最终 20 行回表）
SELECT a.id, a.title, a.summary, a.created_at
FROM articles AS a
INNER JOIN (
  SELECT id
  FROM articles
  WHERE status = 'published'
  ORDER BY created_at DESC, id DESC
  LIMIT 20 OFFSET 100000
) AS page_ids USING (id)
ORDER BY a.created_at DESC, a.id DESC;
```

---

## 2. 条件聚合与时间分桶补零 {#aggregation}

- **条件聚合**：MySQL **不支持 `FILTER (WHERE ...)`**，也不提供内置 HyperLogLog 近似去重函数；条件计数统一写 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)`（或 `COUNT(IF(cond, 1, NULL))`）。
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

## 3. 关联陷阱、递归 CTE 字符串扩宽与窗口 Top-N {#joins-window}

- **`FULL OUTER JOIN` 模拟与 `LEFT JOIN` 退化陷阱**：
  - MySQL 不支持 `FULL OUTER JOIN`，需用 `A LEFT JOIN B ... UNION ALL SELECT ... FROM B LEFT JOIN A WHERE A.id IS NULL` 模拟。
  - 在 `LEFT JOIN` 查询中，若把右表非空条件写在 `WHERE b.status = 'OK'`（而非 `ON` 子句内），优化器会将其**直接退化简化为 `INNER JOIN`**，导致未关联的左表行全部丢失。
- **`LATERAL` 与 CTE 控制**：8.0.14+ 支持 `LEFT JOIN LATERAL (...) AS sub ON TRUE`；CTE 物化与内联可通过优化器提示 `/*+ MERGE(cte_name) */` 或 `/*+ NO_MERGE(cte_name) */` 控制。
- **递归 CTE 锚点类型截断红线**：递归 CTE 的列宽度完全由锚点（第一个 `SELECT`）决定！拼接路径字符串时，**必须在锚点显式 `CAST('/root' AS CHAR(1024))` 扩宽长度**，否则递归层会报 `Data too long` 或静默截断。
- **分组 Top-N**：不支持 `QUALIFY` 与 `IGNORE NULLS`，标准写法为派生表 + `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`。

```sql
-- 递归展开分类路径：锚点必须显式 CAST 扩宽字符串容量！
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

## 4. JSON 多值索引、幂等 Upsert 与中文全文检索 {#json-upsert-fts}

- **JSON 提取、保留空数组展开与多值索引**：
  - `col->>'$.key'` 等价于去引号的 `JSON_UNQUOTE(JSON_EXTRACT(...))`；保留空数组父行展开使用 `LEFT JOIN JSON_TABLE(doc, '$.items[*]' COLUMNS (...)) AS jt ON TRUE`。
  - 标量数组检索可建立 InnoDB **多值索引（Multi-Valued Index）**，配合 `MEMBER OF()`、`JSON_CONTAINS()`、`JSON_OVERLAPS()` 走 `ref` / `range` 访问；**注意创建多值索引当前仅支持 `ALGORITHM=COPY`（会锁表拷贝重建，大表须走在线变更工具）**。
- **幂等 Upsert 与原地 JSON 更新**：
  - MySQL 8.0.20+ 弃用了 `VALUES(col)`，应使用行别名 `INSERT INTO ... VALUES (...) AS new ON DUPLICATE KEY UPDATE col = new.col`。
  - **两大边界行为**：冲突触发更新且值发生变化时，客户端收到的**受影响行数（Affected Rows）为 `2`**（无变化为 `0`，新插入为 `1`）；且**每次冲突更新仍会消耗并跳过自增主键 `AUTO_INCREMENT` 序号**！
  - MySQL 8.4 **不支持 `RETURNING` 子句**；对同一 JSON 列使用 `JSON_SET` / `JSON_REPLACE` / `JSON_REMOVE` 且新值未超出原存储空间时，InnoDB 会自动走二进制原地局部更新（Partial Update），避免重写整列 redo log。
- **中文全文检索**：内置 InnoDB `FULLTEXT` 默认按空格分词，**中文必须加 `WITH PARSER ngram`**（默认 `ngram_token_size = 2`；修改该参数须重启 `mysqld` 并重建索引，且新写入行**必须在事务提交后**才可在全文索引中搜到）。

```sql
-- 1. 多值索引加速标签数组检索
CREATE INDEX idx_articles_tags ON articles ((CAST(tags->'$' AS CHAR(32) ARRAY)));
SELECT id, title FROM articles WHERE 'database' MEMBER OF (tags->'$');

-- 2. MySQL 8.4 标准行别名 Upsert
INSERT INTO daily_counters (stat_date, metric_key, hit_count)
VALUES ('2026-10-01', 'homepage', 1) AS incoming
ON DUPLICATE KEY UPDATE
  hit_count = daily_counters.hit_count + incoming.hit_count;

-- 3. 中文 ngram 全文索引创建与检索
ALTER TABLE articles ADD FULLTEXT INDEX ft_title_body (title, body) WITH PARSER ngram;
SELECT id, title, MATCH(title, body) AGAINST('分布式事务' IN NATURAL LANGUAGE MODE) AS score
FROM articles
WHERE MATCH(title, body) AGAINST('+分布式 +事务' IN BOOLEAN MODE);
```

---

## 5. 执行计划黄金命令与调优红线 {#explain}

- **预估 vs 实测命令**：静态预估用 `EXPLAIN <sql>` 或 `EXPLAIN FORMAT=JSON <sql>`；真实运行剖析使用 MySQL 8.0.18+ **`EXPLAIN ANALYZE <sql>`**（默认输出树状算子每个迭代器的 `actual time`、`rows` 与 `loops`，8.4 亦支持 `EXPLAIN ANALYZE FORMAT=JSON`）。
- **核心诊断指标**：
  1. 传统执行计划看 `type`（`const` / `eq_ref` / `ref` / `range` 正常，出现 `index` 全索引扫或 `ALL` 全表扫需警惕）。
  2. **看 `key_len` 字节数**：精确核验复合索引究竟命中了最左前缀的前几列（例如 `utf8mb4` 下 `VARCHAR(64)` 可空列占 `64 * 4 + 2 + 1 = 259` 字节，范围条件之后的列不会继续用于索引定位）。
  3. 看 `Extra`：`Using index` 表示覆盖索引无需回聚簇索引；出现 `Using temporary` 或 `Using filesort` 需核对分组与排序键顺序。
- **全局慢查询定位**：线上排查 Top 资源消耗 SQL 优先查询 Performance Schema 摘要表：

```sql
SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,
       ROUND(AVG_TIMER_WAIT / 1e9, 2) AS avg_ms,
       SUM_ROWS_EXAMINED, SUM_ROWS_SENT
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;
```

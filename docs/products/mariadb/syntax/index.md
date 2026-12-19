# MariaDB 常用查询与调优语法

MariaDB 与 MySQL 共享早期语法根基，但在 10.5 ～ 11.8 LTS 演进中，两者在**标准分页语法、JSON 存储格式、写操作 `RETURNING`、系统版本化表以及实测执行计划命令**上已经产生明确分叉。通用基础写法可对照 [MySQL 8.4 常用查询语法](/products/mysql/syntax/) 与 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测结果与 `ANALYZE FORMAT=JSON` 计划见 [示例数据操作](../sample-data-ops)。

## 1. 筛选、空值排序与 ANSI 分页扩展 {#pagination}

- **`NULL` 排序与安全相等**：与 MySQL 一致，`ASC` 默认置顶、`DESC` 默认置底，不支持 `NULLS FIRST/LAST`（用 `ORDER BY (col IS NULL), col` 模拟）；`NULL` 安全相等使用 `<=>`；10.11+ / 11.4+ 默认 `utf8mb4` 排序规则常用 `uca1400_ai_ci`（默认大小写与重音均不敏感）。
- **分页双语法支持**：除传统 `LIMIT 20 OFFSET 40` 外，MariaDB 10.6+ 原生支持 SQL 标准 **`OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY`**（含 `WITH TIES` 处理并列边界值！）；深翻页仍应使用 `(created_at, id) < (?, ?)` 行值游标分页。

```sql
-- 1. MariaDB 10.6+ 支持 WITH TIES（若第 10 名有并列高分则一并返回）
SELECT player_id, score
FROM leaderboard
ORDER BY score DESC
OFFSET 0 ROWS FETCH FIRST 10 ROWS WITH TIES;

-- 2. 复合索引行值游标深分页
SELECT id, order_no, created_at
FROM orders
WHERE status = 'SHIPPED'
  AND (created_at, id) < ('2026-10-01 12:00:00', 88210)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. 条件聚合与连续时间轴补零 {#aggregation}

- **条件聚合**：不支持 `FILTER (WHERE ...)`，使用 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)` 或 `COUNT(IF(cond, 1, NULL))`；无内置 HLL 近似去重函数。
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

## 3. 关联下推、递归 CTE 与窗口 Top-N {#joins-window}

- **横向派生表与 `FULL JOIN` 限制**：MariaDB 不直接支持 `FULL OUTER JOIN` 和显式 `LATERAL` 关键字，但优化器支持向关联派生表自动做条件物化/下推；每父行取前 `K` 条最稳妥的跨版本写法是窗口函数 `ROW_NUMBER() OVER (PARTITION BY ...)` 派生表过滤。
- **递归 CTE 锚点扩宽**：与 MySQL 相同，必须写 `WITH RECURSIVE`，且在锚点 `SELECT` 中拼接路径列时必须显式 `CAST(... AS CHAR(1024))` 防止后续层级字符串截断。
- **窗口函数**：支持 `ROWS` 与 `RANGE` 帧（不支持 `GROUPS`、`QUALIFY` 与 `IGNORE NULLS`）；使用 `LAST_VALUE` 时务必显式指定 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`。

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

---

## 4. JSON 存储差异、Upsert + `RETURNING` 与全文检索 {#json-upsert-fts}

- **JSON 本质差异（极其重要）**：在 MariaDB 中，`JSON` 是带 `JSON_VALID()` 检查约束的 **`LONGTEXT` 文本别名**（而非 MySQL 8 的二进制 DOM），且**不支持 MySQL 的 `col->'$.a'` / `col->>'$.a'` 箭头简写语法与 `CAST(... ARRAY)` 多值索引**！
  - 提取纯文本标量必须显式写 `JSON_UNQUOTE(JSON_EXTRACT(doc, '$.a'))` 或 `JSON_VALUE(doc, '$.a')`；
  - 加速 JSON 字段查询通常建立虚拟生成列 `VIRTUAL` + 普通 B+Tree 索引；
  - MariaDB 10.6+ 支持标准 **`JSON_TABLE`** 展开数组（配合 `LEFT JOIN JSON_TABLE(...) ON TRUE` 保留空数组父行）。
- **幂等 Upsert 与原生 `RETURNING` 支持**：
  - MariaDB 的 `INSERT ... RETURNING`、`REPLACE ... RETURNING` 与 `DELETE ... RETURNING` 原生可用（弥补了 MySQL 8.4 无 `RETURNING` 的短板；注意单表 `UPDATE` 暂不支持 `RETURNING`）。
  - Upsert 使用 `INSERT INTO ... ON DUPLICATE KEY UPDATE col = VALUES(col)`，可直接在末尾接 `RETURNING *` 原子拿回写入后的完整行。
- **全文检索**：InnoDB / Mroonga 引擎全文检索；默认 InnoDB `FULLTEXT` 针对中文需启用 Mroonga 插件或应用层预分词（注意 MariaDB 默认发行版不一定内置 MySQL 同款 `ngram` 解析器，建索引前用 `SHOW PLUGINS` 核实）。

```sql
-- 1. JSON_VALUE 生成列索引 + JSON_TABLE 数组展开
ALTER TABLE orders
  ADD COLUMN customer_tier VARCHAR(16) AS (JSON_VALUE(payload, '$.customer.tier')) VIRTUAL,
  ADD INDEX idx_orders_tier (customer_tier);

SELECT o.id, jt.sku, jt.qty
FROM orders AS o
LEFT JOIN JSON_TABLE(
  o.payload, '$.items[*]'
  COLUMNS (
    sku VARCHAR(64) PATH '$.sku',
    qty INT PATH '$.qty'
  )
) AS jt ON TRUE
WHERE o.customer_tier = 'VIP';

-- 2. MariaDB 专属优势：幂等 Upsert 直接附带 RETURNING 拿回最新计数与主键
INSERT INTO api_quotas (app_id, used_calls)
VALUES ('app_901', 1)
ON DUPLICATE KEY UPDATE used_calls = used_calls + 1
RETURNING app_id, used_calls;
```

---

## 5. 执行计划黄金命令：`ANALYZE FORMAT=JSON` {#explain}

- **语法分叉红线**：在 MariaDB 中查看真实运行耗时与扫描行数的官方黄金命令是独立动词 **`ANALYZE FORMAT=JSON <sql>`**（或表格版 `ANALYZE <sql>`），**前面没有 `EXPLAIN` 关键字**！（静态不执行预估计划则与 MySQL 相同，使用 `EXPLAIN <sql>` 或 `EXPLAIN FORMAT=JSON <sql>`）。
- **核心诊断字段**：
  - 对比 `rows`（优化器预估行数）与 **`r_rows`**（引擎真实扫描行数）；
  - 对比 `filtered`（预估过滤百分比）与 **`r_filtered`**（真实保留百分比）；
  - 检查 **`r_loops`**（循环次数）、**`r_total_time_ms`**（算子实测毫秒耗时）、`r_buffer_size` 以及存储引擎统计的 `pages_accessed` / `pages_read_time_ms`。

```sql
-- MariaDB 真实执行计划剖析（注意写语句会真实执行，测试 DML 需放进 START TRANSACTION ... ROLLBACK）
ANALYZE FORMAT=JSON
SELECT id, order_no
FROM orders
WHERE status = 'SHIPPED'
ORDER BY created_at DESC
LIMIT 20;
```

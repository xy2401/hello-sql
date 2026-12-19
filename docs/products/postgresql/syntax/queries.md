# 常用查询、分页、JSONB 与全文检索

本页聚焦 PostgreSQL 日常开发最高频的**只读查询（R）**模式，涵盖筛选与空值语义、行值游标分页、JSONB 检索与模糊/全文匹配。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 筛选、空值排序、大小写与深分页 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **`NULL` 排序与安全相等**：PostgreSQL 默认 **`ASC` 置底（视 `NULL` 大于非空值）、`DESC` 置顶**，原生支持 `NULLS FIRST` / `NULLS LAST`（须与索引定义中的 `NULLS` 方向一致才能免排序扫描）。空串 `''` 与 `NULL` 严格区分；空值安全比较使用 `IS NOT DISTINCT FROM`（不等于用 `IS DISTINCT FROM`）。
- **大小写规则**：默认 `=` 与 `LIKE` 区分大小写（不区分大小写可用 `ILIKE`，或 PostgreSQL 18 起对非确定性 ICU Collation 原生支持的 `LIKE`）。
- **行值游标分页与绑定参数类型陷阱**：深分页优先使用行值构造器 `(ts, id) < (:ts, :id)` 配合复合索引；**务必显式对齐绑定参数类型**（如 `:ts::timestamptz`、`:id::bigint`），否则跨类型比较（如 `timestamp` 列对比 `timestamptz` 参数）会令优化器退化为索引扫描后的回表重检。
- **`NOT IN` 陷阱**：`WHERE dept_id NOT IN (SELECT dept_id FROM archived)` 只要子查询产出一行 `NULL`，整条语句恒返回 **0 行**；一律改写为 `NOT EXISTS`。

```sql
-- 配套复合索引：CREATE INDEX idx_orders_cursor ON orders (status, created_at DESC, id DESC);
SELECT id, order_no, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND (created_at, id) < ('2026-10-01T12:00:00Z'::timestamptz, 900421::bigint)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. JSONB 展开与单元素多条件匹配 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **保留空数组父行的展开写法**：使用 `LEFT JOIN LATERAL jsonb_array_elements(doc->'items') AS item ON TRUE`（PG 17+ 亦支持 SQL 标准 `JSON_TABLE`），避免空数组 `[]` 的父行被静默过滤。
- **同元素多条件检索与 GIN 索引**：必须使用 SQL/JSON path **操作符 `@?` 或 `@@`**（或包含操作符 `@>`）配合 `GIN (doc jsonb_path_ops)` 索引。

::: warning GIN 索引失效红线
切忌将过滤写成 `doc->>'k' = 'v'` 或 `jsonb_path_exists(doc, ...)` 函数形式——这两者均**不会走 `jsonb_path_ops` GIN 索引**！标量高频等值列如需 B-tree 索引，可建表达式索引 `((doc->>'k'))` 或生成列。
:::

```sql
-- 命中 jsonb_path_ops GIN 索引的数组单元素多条件查询
CREATE INDEX idx_orders_payload_gin ON orders USING GIN (payload jsonb_path_ops);

SELECT id
FROM orders
WHERE payload @? '$.items[*] ? (@.sku == "A100" && @.qty >= 2)';
```

---

## 3. 模糊匹配、正则与全文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **前缀 `LIKE 'abc%'`**：在非 `C` 排序规则（如 `en_US.UTF-8`）下不走默认 B-tree，必须建 `CREATE INDEX ... (col text_pattern_ops)`（或 `varchar_pattern_ops`）。
- **任意子串 `%abc%` 与正则 `~`**：启用 `pg_trgm` 扩展并建 `USING GIN (col gin_trgm_ops)` 索引。
- **自然语言全文检索**：使用 `tsvector` + `tsquery` 配合 GIN 索引；内置分词按空白切词，中文全文需配合 `pg_jieba` / `zhparser` 扩展，或退回 `pg_trgm` 三元组匹配。

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_articles_title_trgm ON articles USING GIN (title gin_trgm_ops);

SELECT id, title
FROM articles
WHERE title ILIKE '%游标分页%';
```

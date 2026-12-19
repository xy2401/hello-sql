# 常用查询、分页、JSON 与全文检索

本页聚焦 MySQL 8.0 / 8.4 LTS（InnoDB）日常开发最高频的**只读查询（R）**模式，涵盖空值与排序规则、深分页游标与延迟关联、JSON 多值索引及 `ngram` 中文全文检索。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 筛选、空值排序、排序规则与深分页 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **`NULL` 默认位置与模拟 `NULLS LAST`**：MySQL 认为 `NULL` 最小，**`ASC` 默认置顶、`DESC` 默认置底**，且**不支持 `NULLS FIRST / LAST` 语法**；升序时需将空值排到末尾可写 `ORDER BY (col IS NULL) ASC, col ASC`（注意表达式排序可能阻断利用索引消除 `filesort`）。
- **大小写、重音与安全相等**：8.0+ 默认字符集排序规则为 `utf8mb4_0900_ai_ci`，不仅**不区分大小写（`ci`），连重音符号也不区分（`ai`）**；精确区分大小写须建表或列级指定 `utf8mb4_0900_as_cs` / `utf8mb4_bin`。`NULL` 安全相等操作符为 `<=>`（例如 `a <=> b` 在两侧均为 `NULL` 时返回 `1`）。
- **深分页行值游标与延迟关联**：`LIMIT 20 OFFSET 100000` 会让 InnoDB 扫描并回表/丢弃前 10 万行；深翻页应使用复合索引最左前缀匹配的行值比较 `(created_at, id) < (?, ?)`（或延迟关联先在二级索引子查询取主键 `id` 再回表 `JOIN`）。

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

## 2. JSON 提取、数组展开与多值索引 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **标量提取与保留空数组展开**：`col->>'$.key'` 等价于去引号的 `JSON_UNQUOTE(JSON_EXTRACT(...))`；保留空数组父行展开使用 `LEFT JOIN JSON_TABLE(doc, '$.items[*]' COLUMNS (...)) AS jt ON TRUE`。
- **多值索引加速数组检索**：标量数组检索可建立 InnoDB **多值索引（Multi-Valued Index）**，配合 `MEMBER OF()`、`JSON_CONTAINS()`、`JSON_OVERLAPS()` 走 `ref` / `range` 访问。

::: warning 多值索引建表/加索引锁表红线
创建多值索引当前仅支持 **`ALGORITHM=COPY`**（会锁表拷贝重建整表）；线上大表添加多值索引务必通过在线变更工具或在维护窗口执行。
:::

```sql
-- 1. 多值索引加速标签数组检索
CREATE INDEX idx_articles_tags ON articles ((CAST(tags->'$' AS CHAR(32) ARRAY)));
SELECT id, title FROM articles WHERE 'database' MEMBER OF (tags->'$');

-- 2. JSON_TABLE 展开明细数组（LEFT JOIN ... ON TRUE 保留空数组父行）
SELECT o.id, jt.sku, jt.qty
FROM orders AS o
LEFT JOIN JSON_TABLE(
  o.payload, '$.items[*]'
  COLUMNS (
    sku VARCHAR(64) PATH '$.sku',
    qty INT PATH '$.qty'
  )
) AS jt ON TRUE;
```

---

## 3. 模糊匹配与中文 `ngram` 全文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **前缀 `LIKE 'abc%'`**：遵循列本身的排序规则（默认 `ci` 大小写不敏感），可直接命中普通 B+Tree 索引；前导通配 `'%abc%'` 会退化为全索引/全表扫描。
- **中文全文检索（`WITH PARSER ngram`）**：内置 InnoDB `FULLTEXT` 默认按空格分词，**中文必须加 `WITH PARSER ngram`**（默认 `ngram_token_size = 2`；修改该参数须重启 `mysqld` 并重建索引，且新写入行**必须在事务提交后**才可在全文索引中搜到）。

```sql
-- 中文 ngram 全文索引创建与布尔模式检索
ALTER TABLE articles ADD FULLTEXT INDEX ft_title_body (title, body) WITH PARSER ngram;

SELECT id, title, MATCH(title, body) AGAINST('分布式事务' IN NATURAL LANGUAGE MODE) AS score
FROM articles
WHERE MATCH(title, body) AGAINST('+分布式 +事务' IN BOOLEAN MODE);
```

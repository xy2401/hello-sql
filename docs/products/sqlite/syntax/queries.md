# 常用查询、分页、JSONB 与 FTS5 全文检索

本页聚焦 SQLite 3.30 ～ 3.53 日常开发最高频的**只读查询（R）**模式，涵盖空值语义与混合大小写规则、行值游标分页、3.45+ 二进制 `JSONB` 以及 `FTS5 trigram` 中文检索。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 筛选、空值排序、混合大小写与行值游标 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **`NULL` 排序与安全相等**：默认视 `NULL` 小于任何值，**`ASC` 置顶、`DESC` 置底**；SQLite 3.30.0+ 原生支持 `NULLS FIRST` / `NULLS LAST`。空值安全相等可写 `a IS b`（不等于写 `a IS NOT b`），3.39.0+ 亦支持标准全称 `IS NOT DISTINCT FROM`。
- **大小写混合规则（易错点）**：
  - `=` 默认使用 `BINARY` 排序规则，**严格区分大小写**（除非列或表达式加 `COLLATE NOCASE`）；
  - `LIKE` 默认对 **ASCII 英文字符（`A-Z`/`a-z`）不区分大小写**，但对非 ASCII 字符（如带重音拉丁字母）**依然区分大小写**！旧版 `PRAGMA case_sensitive_like` 已被官方标记弃用，区分大小写的模式匹配应改用 `GLOB 'Star*'`。
- **行值构造器游标分页**：原生支持 `(created_at, id) < (?, ?)` 行值比较，配合复合索引即可实现常数级延迟的深翻页：

```sql
-- 配套索引：CREATE INDEX idx_notes_cursor ON notes (folder_id, updated_at DESC, id DESC);
SELECT id, title, updated_at
FROM notes
WHERE folder_id = 7
  AND (updated_at, id) < ('2026-10-01T12:00:00Z', 4092)
ORDER BY updated_at DESC, id DESC
LIMIT 20;
```

---

## 2. JSON 提取、`json_each` 与 3.45+ 二进制 `JSONB` {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **标量提取与保留空数组展开**：支持 `doc->>'$.key'` 提取标量值（`->` 保留 JSON 字面量）；保留空数组父行展开写 `LEFT JOIN json_each(doc, '$.items')`。
- **3.45+ 二进制 `JSONB`**：SQLite 3.45.0+ 支持 `jsonb()` 二进制存储格式（`BLOB` 列），可省去重复文本解析开销；**注意 SQLite `JSONB` 的字节编码仅限 SQLite 内部函数使用，与 PostgreSQL `JSONB` 二进制格式互不兼容**。

```sql
-- 提取顶层标量并展开 items 数组（LEFT JOIN json_each 保留空数组父行）
SELECT
  o.id,
  o.payload->>'$.customer.tier' AS tier,
  item.value->>'$.sku' AS sku,
  CAST(item.value->>'$.qty' AS INTEGER) AS qty
FROM orders AS o
LEFT JOIN json_each(o.payload, '$.items') AS item;
```

---

## 3. 前缀 `LIKE` 索引与 FTS5 `trigram` 中文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **前缀 `LIKE 'abc%'` 必须声明 `COLLATE NOCASE`**：左前缀 `LIKE 'abc%'` 默认大小写不敏感，因此普通 `BINARY` B-tree 索引无法加速它，列或索引必须声明 `COLLATE NOCASE`！
- **FTS5 `trigram` 中文与子串检索**：全文与任意子串搜索使用内置虚拟表 **FTS5**；开启 `tokenize = 'trigram'` 后，即使没有中文分词词典也能用倒排索引加速任意 **≥3 个字符**的中文 `MATCH` 或 `LIKE '%关键词%'`（注意 **1～2 字的短词无法构成三元组，会自动回退全表扫描**）。

```sql
-- FTS5 trigram 加速中文及代码任意子串检索（>= 3 字符）
CREATE VIRTUAL TABLE notes_fts USING fts5(title, body, tokenize = 'trigram');

SELECT rowid, highlight(notes_fts, 1, '[', ']') AS snippet
FROM notes_fts
WHERE notes_fts MATCH '分布式事务'
ORDER BY rank
LIMIT 10;
```

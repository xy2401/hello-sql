# 常用查询、分页、嵌套类型与全文检索

本页聚焦 DuckDB 日常分析与开发最高频的**只读查询（R）**模式，涵盖空值默认排序与列表三值逻辑差异、行值游标分页、JSON 与原生 `LIST` / `STRUCT` 高阶函数过滤以及向量化文本与 FTS 全文检索。变更类操作见 [新增、更新、Upsert 与删除](./writes)。

## 1. 筛选、升降序均 `NULLS LAST` 与列表三值语义 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **独特的 `NULL` 默认排序（迁移高频差异点）**：与 PostgreSQL（`DESC` 时 `NULL` 置顶）和 MySQL（`ASC` 时 `NULL` 置顶）都不同，DuckDB 默认无论 **`ASC` 还是 `DESC` 均把 `NULL` 置于末尾（`NULLS LAST`）**！需要指定落点时显式写 `NULLS FIRST` / `NULLS LAST`。
- **大小写与安全相等**：默认比较区分大小写（不区分大小写用 `ILIKE`）；`NULL` 安全相等使用 `IS NOT DISTINCT FROM`（不等于用 `IS DISTINCT FROM`）。
- **标量 `IN (...)` vs 列表 `IN [...]` 的三值逻辑差异**：
  - 标准 SQL 元组 `1 IN (0, NULL)` 按三值逻辑返回 **`NULL`**；
  - DuckDB 原生列表包含运算 `1 IN [0, NULL]`（等价于 `list_contains([0, NULL], 1)`）返回布尔值 **`false`**！
- **分页**：支持 `LIMIT 20 OFFSET 40` 与复合行值比较 `(ts, id) < (?, ?)`。

```sql
-- 1. 验证元组 IN 与列表 IN 的三值语义差异，以及空值安全比较
SELECT
  (1 IN (0, NULL)) AS sql_in_tuple,       -- 结果为 NULL
  (1 IN [0, NULL]) AS duckdb_in_list,     -- 结果为 false
  (NULL IS NOT DISTINCT FROM NULL) AS eq; -- 结果为 true

-- 2. 行值游标分页（显式指定 NULLS 方向便于跨库对齐）
SELECT id, order_no, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND (created_at, id) < (TIMESTAMPTZ '2026-10-01 12:00:00Z', 900421)
ORDER BY created_at DESC NULLS LAST, id DESC
LIMIT 20;
```

---

## 2. JSON 与原生 `LIST` / `STRUCT` 嵌套检索 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **JSON 提取**：支持 PostgreSQL / JSONPath 风格 `doc->>'$.a'` 提取文本，以及 `json_extract` / `json_extract_string` 等向量化函数。
- **保留空数组父行的 `UNNEST` 展开**：对原生强类型数组列（`STRUCT(...)[]`）执行保留空数组父行的展开写 `LEFT JOIN LATERAL UNNEST(items) AS u(item) ON TRUE`，避免空列表 `[]` 对应的父行被静默过滤。
- **对象数组同元素多条件匹配（Lambda 高阶函数）**：无需展开表，直接用 `list_any(items, lambda x: x.qty > 5 AND x.price < 100)` 或 `len(list_filter(items, lambda x: ...)) > 0` 纯向量化执行。

::: warning DuckDB 2.0 Lambda 语法变化
DuckDB 2.0 起已弃用旧版单箭头 `x -> ...` 写法以免与 JSON 提取符 `->` 冲突，统一推荐使用标准 `lambda item: ...` 语法。
:::

```sql
-- 1. Lambda 高阶函数（DuckDB 2.0 lambda item: 语法）避免跨元素误匹配
SELECT order_id
FROM order_batches
WHERE len(list_filter(items, lambda item: item.qty > 5 AND item.unit_price < 100)) > 0;

-- 2. 保留空数组父行的 LATERAL UNNEST 展开
SELECT b.order_id, u.item.sku, u.item.qty
FROM order_batches AS b
LEFT JOIN LATERAL UNNEST(b.items) AS u(item) ON TRUE;
```

---

## 3. 模糊匹配、正则与 BM25 全文检索 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **向量化字符串匹配**：内置 `ILIKE`、`prefix(col, 'abc')`、`contains(col, 'sub')`、`regexp_matches(col, pattern)` 均在列存向量块上高速执行，无需额外建索引即可应对中大型数据集。
- **基于 BM25 的全文倒排索引**：对文档库需要相关性排序检索时，加载官方 `fts` 扩展并通过 `PRAGMA create_fts_index(...)` 构建倒排索引，再使用 `match_bm25` 评分过滤。

```sql
-- 1. 高吞吐向量化子串与正则匹配
SELECT id, title
FROM articles
WHERE contains(lower(title), 'duckdb')
   OR regexp_matches(title, 'asof|qualify', 'i');

-- 2. 官方 fts 扩展构建 BM25 全文索引并按相关性排序
INSTALL fts;
LOAD fts;
PRAGMA create_fts_index('articles', 'id', 'title', 'body');

SELECT id, title, fts_main_articles.match_bm25(id, 'vectorized parquet') AS score
FROM articles
WHERE score IS NOT NULL
ORDER BY score DESC
LIMIT 10;
```

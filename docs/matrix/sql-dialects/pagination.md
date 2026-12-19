# 筛选、空值语义与游标分页

三值逻辑（`TRUE` / `FALSE` / `UNKNOWN`）、空字符串与字段缺失语义、默认大小写排序规则，以及 `NULL` 在索引首尾的落点，是跨数据库迁移时最容易导致**结果行数或翻页顺序静默不一致**的根源。

## 1. 空值（NULL）与字段缺失语义

### `NULL` 在排序中的默认落点
- **升序置底、降序置顶（视 `NULL` 为最大值）**：[PostgreSQL](/products/postgresql/syntax/queries#pagination)、[TimescaleDB](/products/timescaledb/syntax/queries#pagination)、[Oracle](/products/oracle/syntax/queries#pagination)（均支持 `NULLS FIRST` / `NULLS LAST`）。
- **升序置顶、降序置底（视 `NULL` 为最小值）**：[MySQL 8.4 / MariaDB](/products/mysql/syntax/queries#pagination)、[SQLite](/products/sqlite/syntax/queries#pagination)（3.30+ 支持 `NULLS FIRST/LAST`）、[SQL Server](/products/mssqlserver/syntax/queries#pagination)。MySQL 与 SQL Server 不支持 `NULLS LAST`，需改写为 `ORDER BY (col IS NULL), col` 或 `ORDER BY CASE WHEN col IS NULL THEN 1 ELSE 0 END, col`。
- **升降序默认均置底**：[DuckDB](/products/duckdb/syntax/queries#pagination)、[ClickHouse](/products/clickhouse/syntax/queries#pagination)（ClickHouse 按 `值 → NaN → NULL` 排序，且每个 `Nullable(T)` 列都会附带 `UInt8` 掩码开销，建议尽量用类型哨兵值替代）。
- **非关系型引擎**：[MongoDB](/products/mongodb/syntax/queries#filter) 按 BSON 类型序排列（`null` 与缺失同序）；[Elasticsearch](/products/elasticsearch/syntax/queries#pagination) 默认不将 `null` 或空数组 `[]` 写入倒排与 DocValues。

### `NULL` 安全相等与特殊陷阱
- **标准 `IS NOT DISTINCT FROM`**：PostgreSQL、TimescaleDB、SQLite（3.39+）、DuckDB、SQL Server（2022+）。
- **运算符与函数替代**：MySQL / MariaDB 与 ClickHouse 用 `<=>`；Oracle 无原生运算符，惯用 `DECODE(a, b, 1, 0) = 1`。
- **MongoDB 区分 `null` 与字段缺失**：`{ field: null }` 会**同时命中**值为 `null` 和缺少该字段的文档；仅查 `null` 需用 `{ field: { $type: 10 } }`，仅查缺失用 `{ field: { $exists: false } }`。注意**聚合表达式内不支持 `$exists`**，须改用 `$type: "missing"`。
- **Elasticsearch 检索空值**：需在 Mapping 中配置同类型 `null_value`，或使用 `must_not: { exists: { field } }`。

::: warning 迁移高频红线
- **Oracle 空串等价 `NULL`**：`col = ''` 永不为真，必须写 `IS NULL`；`IN` 列表 ≤21c 限 1,000 项，23ai/26ai 放宽至 65,535。
- **`NOT IN` 含 `NULL` 返回 0 行**：在标准三值逻辑下，子查询或列表只要含一个 `NULL`，`NOT IN` 整条判断变为 `UNKNOWN`，应优先改用 `NOT EXISTS`。
- **DuckDB 集合语义差异**：`1 IN (0, NULL)` 得 `NULL`，但列表表达式 `1 IN [0, NULL]` 得 `false`。
:::

---

## 2. 默认大小写与重音规则

- **默认大小写敏感**：PostgreSQL（PG18 起支持非确定性 ICU Collation 下的 `LIKE`）、TimescaleDB、DuckDB、Oracle、ClickHouse（不敏感用 `ILIKE`）、MongoDB（可显式配置不敏感 Collation）。
- **默认大小写不敏感**：MySQL 8.4 / MariaDB（默认 `utf8mb4_0900_ai_ci`，连重音也不敏感）、SQL Server（常见默认 `SQL_Latin1_General_CP1_CI_AS`）。
- **混合行为**：SQLite 的 `=` 区分大小写，但 `LIKE` 仅对 ASCII 不敏感（非 ASCII 字符仍敏感，`PRAGMA case_sensitive_like` 已弃用）；Elasticsearch / OpenSearch 取决于 `text` 分词器或 `keyword` 的 normalizer 配置。

---

## 3. 偏移分页 vs 游标分页（Keyset Pagination）

深翻页场景下，`OFFSET N` / `skip(N)` / `from + size` 必须扫描并丢弃前 `N` 条索引项，性能随页码线性劣化（Elasticsearch 默认更对 `from + size` 设了 **10,000** 的硬上限 `index.max_result_window`）。

生产环境的无限滚动或大表导出应采用**游标分页（Keyset / Seek Pagination）**：利用上一页最后一条记录的「排序键 + 唯一决胜键（如 `id` / `_id`）」直接定位索引起点。

::: code-group
```sql [PostgreSQL / DuckDB / SQLite / ClickHouse]
-- 行值构造器游标分页（需匹配复合索引 (status, created_at DESC, id DESC)）
-- 注意：PostgreSQL 务必显式对齐参数类型，避免隐式转换导致索引退化回表重检
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
  AND (created_at, id) < (TIMESTAMPTZ '2026-06-01T12:00:00Z', 10482::bigint)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

```sql [MySQL 8.4 / MariaDB]
-- 行值比较须严格匹配复合索引最左前缀；MariaDB 另支持标准 OFFSET ... FETCH NEXT
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
  AND (created_at, id) < ('2026-06-01 12:00:00', 10482)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

```sql [SQL Server / Oracle]
-- 不支持有序行值比较 (a, b) < (x, y)，展开为等价 OR
-- 优化器可将其编译为复合索引上的多区间 Index Seek
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
  AND (created_at < @last_ts OR (created_at = @last_ts AND id < @last_id))
ORDER BY created_at DESC, id DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

```javascript [MongoDB]
// 复合索引 { year: 1, 'imdb.rating': -1, _id: -1 } 下，
// $or 双分支游标会触发优化器生成 SORT_MERGE 计划，无需阻塞式内存排序
db.movies.find({
  year: 2015,
  $or: [
    { 'imdb.rating': { $lt: 8.1 } },
    { 'imdb.rating': 8.1, _id: { $lt: ObjectId('573a13eef29313caabdd60f1') } }
  ]
}).sort({ 'imdb.rating': -1, _id: -1 }).limit(20);
```

```json [Elasticsearch / OpenSearch]
// 配合 Point in Time (PIT) 保持快照一致，不再推荐已弃用的 scroll
{
  "size": 20,
  "query": { "term": { "status": "published" } },
  "sort": [
    { "created_at": "desc" },
    { "_shard_doc": "asc" }
  ],
  "pit": { "id": "<pit_id>", "keep_alive": "1m" },
  "search_after": [1780315200000, 42]
}
```
:::

## 各库专章

<div class="db-chapter-links">
  <a href="/products/postgresql/syntax/queries#pagination"><DatabaseLogo id="postgresql" :size="20" /><span>PostgreSQL</span></a>
  <a href="/products/mysql/syntax/queries#pagination"><DatabaseLogo id="mysql" :size="20" /><span>MySQL</span></a>
  <a href="/products/mariadb/syntax/queries#pagination"><DatabaseLogo id="mariadb" :size="20" /><span>MariaDB</span></a>
  <a href="/products/sqlite/syntax/queries#pagination"><DatabaseLogo id="sqlite" :size="20" /><span>SQLite</span></a>
  <a href="/products/duckdb/syntax/queries#pagination"><DatabaseLogo id="duckdb" :size="20" /><span>DuckDB</span></a>
  <a href="/products/mssqlserver/syntax/queries#pagination"><DatabaseLogo id="sql-server" :size="20" /><span>SQL Server</span></a>
  <a href="/products/oracle/syntax/queries#pagination"><DatabaseLogo id="oracle" :size="20" /><span>Oracle</span></a>
  <a href="/products/clickhouse/syntax/queries#pagination"><DatabaseLogo id="clickhouse" :size="20" /><span>ClickHouse</span></a>
  <a href="/products/timescaledb/syntax/queries#pagination"><DatabaseLogo id="timescaledb" :size="20" /><span>TimescaleDB</span></a>
  <a href="/products/mongodb/syntax/queries#pagination"><DatabaseLogo id="mongodb" :size="20" /><span>MongoDB</span></a>
  <a href="/products/elasticsearch/syntax/queries#pagination"><DatabaseLogo id="elasticsearch" :size="20" /><span>Elasticsearch</span></a>
</div>

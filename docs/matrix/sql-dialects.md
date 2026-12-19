# SQL 方言与跨库常用查询对比

不同数据库即使提供相似的 SQL 子集或声明式 API，在**三值逻辑与空值排序、大小写规则、近似去重（HyperLogLog）、连续分桶补零、横向连接与递归防环、数组同元素匹配、并发 Upsert 边界及执行计划指标**上仍有显著差异。本页按 5 大工程维度将 10 类主流引擎放在同一坐标系下横向对照，并直达各数据库专章的对应锚点。

## 查询能力总览矩阵 {#capability-matrix}

| 查询维度 | [PostgreSQL](/products/postgresql/syntax/) | [MySQL 8.4](/products/mysql/syntax/) / [MariaDB](/products/mariadb/syntax/) | [SQLite](/products/sqlite/syntax/) | [SQL Server](/products/mssqlserver/syntax/) | [Oracle](/products/oracle/syntax/) | [DuckDB](/products/duckdb/syntax/) | [ClickHouse](/products/clickhouse/syntax/) | [TimescaleDB](/products/timescaledb/syntax/) | [MongoDB](/products/mongodb/syntax/) | [Elasticsearch](/products/elasticsearch/syntax/) / [OpenSearch](/products/opensearch/syntax/) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [筛选、空值与分页](#pagination) | [`IS NOT DISTINCT FROM` + 行值游标](/products/postgresql/syntax/#pagination) | [`<=>` + 最左前缀复合游标](/products/mysql/syntax/#pagination)（[MariaDB 支持 `FETCH`](/products/mariadb/syntax/#pagination)） | [`IS` / `IS NOT DISTINCT FROM` + 行值游标](/products/sqlite/syntax/#pagination) | [`IS NOT DISTINCT FROM` (2022+) + `OR` 展开游标](/products/mssqlserver/syntax/#pagination) | [`''` 等同 `NULL`、`DECODE` + `OR` 游标](/products/oracle/syntax/#pagination) | [升降序默认 `NULLS LAST` + 行值游标](/products/duckdb/syntax/#pagination) | [`Nullable` 掩码 + 行值游标](/products/clickhouse/syntax/#pagination) | [继承 PG + 左闭右开时间窗](/products/timescaledb/syntax/#pagination) | [`$type: 10` / `$exists` + `$or` `SORT_MERGE`](/products/mongodb/syntax/mql#pagination) | [`null_value` + `search_after` 与 `PIT`](/products/elasticsearch/syntax/#pagination) |
| [聚合、去重与分桶](#group-vs-bucket) | [`FILTER`、`date_bin`、`width_bucket`](/products/postgresql/syntax/#aggregation) | [`SUM(CASE)`、时间戳整除 + 递归 CTE](/products/mysql/syntax/#aggregation) | [`FILTER` (3.30+)、`strftime` + 递归 CTE](/products/sqlite/syntax/#aggregation) | [`APPROX_COUNT_DISTINCT`、`DATE_BUCKET` (2022+)](/products/mssqlserver/syntax/#aggregation) | [`APPROX_COUNT_DISTINCT_DETAIL`、`WIDTH_BUCKET`](/products/oracle/syntax/#aggregation) | [`approx_count_distinct`、`time_bucket`](/products/duckdb/syntax/#aggregation) | [`countIf`、`uniq`、`WITH FILL INTERPOLATE`](/products/clickhouse/syntax/#aggregation) | [`hyperloglog`、`time_bucket_gapfill`、`locf`](/products/timescaledb/syntax/#aggregation) | [`$cond`、`$bucket`、`$dateTrunc`、`$densify`+`$fill`](/products/mongodb/syntax/aggregation#bucket) | [`cardinality` (HLL++)、`date_histogram`](/products/elasticsearch/syntax/#aggregation) |
| [关联与递归 CTE](#joins-cte) | [完整 `JOIN`、`LATERAL`、PG14+ `CYCLE`](/products/postgresql/syntax/#joins-window) | [无直接 `FULL JOIN`、8.0.14+ `LATERAL`](/products/mysql/syntax/#joins-window) | [3.39+ `FULL JOIN`、无通用 `LATERAL`](/products/sqlite/syntax/#joins-window) | [`CROSS/OUTER APPLY`、`MAXRECURSION`](/products/mssqlserver/syntax/#joins-window) | [`APPLY`/`LATERAL`、`CONNECT BY NOCYCLE`](/products/oracle/syntax/#joins-window) | [`LATERAL`、`ASOF JOIN`、`WITH RECURSIVE`](/products/duckdb/syntax/#joins-window) | [`ASOF JOIN`、小表放右侧、`GLOBAL JOIN`](/products/clickhouse/syntax/#joins-window) | [继承 PG](/products/timescaledb/syntax/#joins-window) | [`$lookup` 子管道、`$graphLookup`](/products/mongodb/syntax/aggregation#lookup) | [反范式宽表、父子 `join` 强制同分片 `routing`](/products/elasticsearch/syntax/#joins-window) |
| [窗口函数与 Top-N](#window-topn) | [`DISTINCT ON`、PG19+ `IGNORE NULLS`](/products/postgresql/syntax/#joins-window) | [`ROW_NUMBER()` 派生表、无 `IGNORE NULLS`](/products/mysql/syntax/#joins-window) | [`ROWS`/`RANGE`/`GROUPS`、无 `IGNORE NULLS`](/products/sqlite/syntax/#joins-window) | [2022+ `IGNORE NULLS`、`RANGE` 限无界/当前行](/products/mssqlserver/syntax/#joins-window) | [26ai+ `QUALIFY`、原生 `IGNORE NULLS`](/products/oracle/syntax/#joins-window) | [`QUALIFY`、`IGNORE NULLS`、`EXCLUDE`、`fill()`](/products/duckdb/syntax/#joins-window) | [`LIMIT n BY`、`QUALIFY`、`lagInFrame`](/products/clickhouse/syntax/#joins-window) | [`DISTINCT ON` SkipScan (≥26× 加速)](/products/timescaledb/syntax/#joins-window) | [`$group`+`$topN`、`$setWindowFields`](/products/mongodb/syntax/aggregation#window) | [`terms`+`top_hits`、顶层 `collapse`](/products/elasticsearch/syntax/#joins-window) |
| [JSON 与数组匹配](#json-arrays) | [`JSONB`、`@?` + `jsonb_path_ops` GIN](/products/postgresql/syntax/#json-upsert-fts) | [`JSON_TABLE`、多值索引 `CAST(... ARRAY)`](/products/mysql/syntax/#json-upsert-fts) | [3.45+ 二进制 `JSONB`、`json_each`](/products/sqlite/syntax/#json-upsert-fts) | [`OPENJSON`、2025 原生 `json` + `JSON INDEX`](/products/mssqlserver/syntax/#json-upsert-fts) | [`JSON_TABLE`、`JSON_EXISTS`、`JSON_TRANSFORM`](/products/oracle/syntax/#json-upsert-fts) | [`STRUCT`/`LIST`、`UNNEST`、列表高阶函数](/products/duckdb/syntax/#json-upsert-fts) | [25.3+ 列式 `JSON`、`LEFT ARRAY JOIN`、`arrayExists`](/products/clickhouse/syntax/#json-upsert-fts) | [继承 PG](/products/timescaledb/syntax/#json-upsert-fts) | [`$elemMatch`、Multikey 限单数组列](/products/mongodb/syntax/mql#arrays) | [`nested` 对象数组、动态键值 `flattened`](/products/elasticsearch/syntax/#json-upsert-fts) |
| [幂等写入与返回行](#upsert) | [`ON CONFLICT`、PG18 `RETURNING OLD/NEW`](/products/postgresql/syntax/#json-upsert-fts) | [`AS new ON DUPLICATE KEY`（[MariaDB 支持 `RETURNING`](/products/mariadb/syntax/#json-upsert-fts)）](/products/mysql/syntax/#json-upsert-fts) | [`ON CONFLICT DO UPDATE ... RETURNING`](/products/sqlite/syntax/#json-upsert-fts) | [`MERGE WITH (HOLDLOCK)` + `OUTPUT`](/products/mssqlserver/syntax/#json-upsert-fts) | [`MERGE` + 23ai+ `RETURNING OLD/NEW`](/products/oracle/syntax/#json-upsert-fts) | [`ON CONFLICT`、`MERGE ... RETURNING merge_action`](/products/duckdb/syntax/#json-upsert-fts) | [`ReplacingMergeTree(ver, is_deleted)` + `FINAL`](/products/clickhouse/syntax/#json-upsert-fts) | [继承 PG](/products/timescaledb/syntax/#json-upsert-fts) | [`updateOne(upsert)` + `E11000` 重试、`findOneAndUpdate`](/products/mongodb/syntax/mql#write-upsert) | [`_update` + `doc_as_upsert`、`if_seq_no`](/products/elasticsearch/syntax/#json-upsert-fts) |
| [模糊与全文检索](#text-search) | [`text_pattern_ops`、`pg_trgm`、`tsvector`](/products/postgresql/syntax/#json-upsert-fts) | [`FULLTEXT` 中文必配 `WITH PARSER ngram`](/products/mysql/syntax/#json-upsert-fts) | [`NOCASE`、`FTS5` `tokenize='trigram'`](/products/sqlite/syntax/#json-upsert-fts) | [2025 `REGEXP_LIKE` 区分大小写、单 `KEY INDEX`](/products/mssqlserver/syntax/#json-upsert-fts) | [Oracle Text `CHINESE_LEXER` 手动 `SYNC_INDEX`](/products/oracle/syntax/#json-upsert-fts) | [`ILIKE`、`regexp_matches`、`fts` 扩展](/products/duckdb/syntax/#json-upsert-fts) | [26.2+ GA 倒排 `text` 索引 + `hasAllTokens`](/products/clickhouse/syntax/#json-upsert-fts) | [继承 PG](/products/timescaledb/syntax/#json-upsert-fts) | [`$regex` 不感知 Collation、Lucene `$search`](/products/mongodb/syntax/mql#text) | [`wildcard` 字段、`BM25` + `bool.filter`](/products/elasticsearch/syntax/#json-upsert-fts) |
| [执行计划与调优](#explain) | [`EXPLAIN (ANALYZE, BUFFERS, VERBOSE)`](/products/postgresql/syntax/#explain) | [MySQL `EXPLAIN ANALYZE`](/products/mysql/syntax/#explain)；[MariaDB `ANALYZE FORMAT=JSON`](/products/mariadb/syntax/#explain) | [`EXPLAIN QUERY PLAN`（裸 `EXPLAIN` 为字节码）](/products/sqlite/syntax/#explain) | [`SET STATISTICS IO, TIME, XML ON`](/products/mssqlserver/syntax/#explain) | [`GATHER_PLAN_STATISTICS` + `DISPLAY_CURSOR`](/products/oracle/syntax/#explain) | [`EXPLAIN ANALYZE` 向量化算子树](/products/duckdb/syntax/#explain) | [`EXPLAIN PLAN indexes = 1` + `system.query_log`](/products/clickhouse/syntax/#explain) | [同 PG（核验 Chunk 裁剪）](/products/timescaledb/syntax/#explain) | [`explain('executionStats')`](/products/mongodb/sample-data-ops) | [`"profile": true` (`?human=true`)](/products/elasticsearch/syntax/#explain) |

---

## 1. 筛选、空值与游标分页 {#pagination}

三值逻辑（`TRUE` / `FALSE` / `UNKNOWN`）、空字符串与字段缺失语义、默认大小写排序规则以及 `NULL` 在索引首尾的落点，是跨数据库迁移中最容易造成结果行数静默不一致的根源。

### 10 类引擎空值、大小写与深分页规格对照

| 数据库引擎 | `NULL` 默认排序位置 | `NULLS FIRST/LAST` | 空串 `''` 等价 `NULL` | 默认大小写与重音规则 | `NULL` 安全相等 | 偏移分页 | 游标 / 深分页惯用写法 | 高频踩坑要点 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#pagination) | `ASC` 置底 / `DESC` 置顶 | 支持 | 否 | 敏感（PG18 支持非确定性 ICU `LIKE`） | `IS NOT DISTINCT FROM` | `LIMIT 20 OFFSET 40` / `FETCH NEXT` | `WHERE (ts, id) < (:ts::timestamptz, :id::bigint)` | 绑定参数类型不匹配会退化为回表重检；`NOT IN` 含 `NULL` 返回 0 行 |
| [MySQL 8.4](/products/mysql/syntax/#pagination) / [MariaDB](/products/mariadb/syntax/#pagination) | `ASC` 置顶 / `DESC` 置底 | 不支持 | 否 | 不敏感（`utf8mb4_0900_ai_ci` 重音亦不敏感） | `<=>` | `LIMIT 20 OFFSET 40`（MariaDB 另支持 `FETCH`） | `WHERE (ts, id) < (?, ?)`（须匹配复合索引最左前缀） | 缺 `NULLS LAST` 需写 `ORDER BY (col IS NULL), col` |
| [SQLite](/products/sqlite/syntax/#pagination) | `ASC` 置顶 / `DESC` 置底 | 支持 (3.30+) | 否 | 混合（`=` 敏感；`LIKE` 仅 ASCII 不敏感） | `IS` / `IS NOT DISTINCT FROM` (3.39+) | `LIMIT 20 OFFSET 40` | `WHERE (ts, id) < (?, ?)` | `PRAGMA case_sensitive_like` 已弃用；非 ASCII 字符 `LIKE` 仍区分大小写 |
| [DuckDB](/products/duckdb/syntax/#pagination) | 升降序默认**均置底** | 支持 | 否 | 敏感 | `IS NOT DISTINCT FROM` | `LIMIT 20 OFFSET 40` | `WHERE (ts, id) < (?, ?)` | 升降序均默认 `NULLS LAST`；`1 IN (0, NULL)` 得 `NULL`，而列表 `1 IN [0, NULL]` 得 `false` |
| [SQL Server](/products/mssqlserver/syntax/#pagination) | `ASC` 置顶 / `DESC` 置底 | 不支持 | 否 | 不敏感（`SQL_Latin1_General_CP1_CI_AS`） | `IS NOT DISTINCT FROM` (2022+) | `ORDER BY ... OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY` | `WHERE ts < @ts OR (ts = @ts AND id < @id)` | 无有序行值比较，须展开为 `OR`（优化器可编译为多区间 Index Seek）；`NULLS LAST` 用 `CASE` |
| [Oracle](/products/oracle/syntax/#pagination) | `ASC` 置底 / `DESC` 置顶 | 支持 | **是（`''` 等同 `NULL`）** | 敏感 | 无原生（用 `DECODE(a, b, 1, 0) = 1`） | `OFFSET 40 ROWS FETCH NEXT 20 ROWS ONLY` | `WHERE ts < :ts OR (ts = :ts AND id < :id)` | `col = ''` 永不为真，须写 `IS NULL`；`IN` 列表 ≤21c 限 1,000，23ai/26ai 放宽至 65,535 |
| [ClickHouse](/products/clickhouse/syntax/#pagination) | 升降序默认均置底（`值 → NaN → NULL`） | 支持 | 否（需显式 `Nullable(T)`） | 敏感（`ILIKE` 不敏感） | 显式处理 `Nullable` / `<=>` (`isNotDistinctFrom`) | `LIMIT 20 OFFSET 40` | `WHERE (ts, id) < (?, ?)` | 每个 `Nullable` 列附带额外 `UInt8` 掩码与性能损耗，建议尽量用类型哨兵值替代 |
| [TimescaleDB](/products/timescaledb/syntax/#pagination) | `ASC` 置底 / `DESC` 置顶 | 支持 | 否 | 敏感 | `IS NOT DISTINCT FROM` | `LIMIT 20 OFFSET 40` | `WHERE (ts, id) < (:ts, :id)` | 行为继承 PostgreSQL；时间分区裁剪统一采用左闭右开 `>= AND <` |
| [MongoDB](/products/mongodb/syntax/mql#filter) | 按 BSON 类型序（`null` 与缺失同序） | 不适用 | 否（`{ f: null }` 兼中缺失） | 敏感（可配 Collation CI） | `{ f: null }`（含缺失）/ `{ f: { $type: 10 } }`（仅 `null`） | `sort(...).skip(40).limit(20)` | `$or` 双分支复合键过滤（触发 `SORT_MERGE`） | 仅查字段缺失用 `$exists: false`；**聚合表达式内不支持 `$exists`，须改用 `$type: "missing"`** |
| [Elasticsearch](/products/elasticsearch/syntax/#pagination) / OpenSearch | `null` 默认不入倒排/DocValues | 不适用 | 否（空数组 `[]` 亦不入索引） | 混合（取决于 `text` 分词器或 `keyword` normalizer） | Mapping 配置同类型 `null_value` | `"from": 40, "size": 20` | `search_after` + `PIT`（自动附带隐式 `_shard_doc` 决胜键） | `from + size` 默认硬上限 **10,000**（`index.max_result_window`）；深分页不再推荐 `scroll` |

### 游标分页（Keyset Pagination）跨方言标准写法

```sql
-- 1. PostgreSQL / MySQL 8.4 / SQLite / DuckDB / ClickHouse：行值构造器游标分页
-- 注意：PostgreSQL 务必显式对齐参数类型（如 ::timestamptz, ::bigint），防止隐式类型转换导致索引退化回表重检
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
  AND (created_at, id) < (TIMESTAMPTZ '2026-06-01T12:00:00Z', 10482::bigint)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- 2. SQL Server / Oracle：不支持 (a, b) < (x, y) 行比较，展开为等价 OR（命中 (status, created_at DESC, id DESC) 多区间 Index Seek）
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
  AND (created_at < @last_ts OR (created_at = @last_ts AND id < @last_id))
ORDER BY created_at DESC, id DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

```javascript
// 3. MongoDB：$or 双分支游标（复合索引 { year: 1, 'imdb.rating': -1, _id: -1 } 下由优化器生成 SORT_MERGE 计划）
db.movies.find({
  year: 2015,
  $or: [
    { 'imdb.rating': { $lt: 8.1 } },
    { 'imdb.rating': 8.1, _id: { $lt: ObjectId('573a13eef29313caabdd60f1') } }
  ]
}).sort({ 'imdb.rating': -1, _id: -1 }).limit(20);
```

---

## 2. 聚合分组、近似去重与区间分桶 {#group-vs-bucket}

高吞吐统计除了离散 `GROUP BY` 外，核心需要解决三件事：**单趟扫描多条件计数**、**高基数列的低内存近似去重（HyperLogLog）**，以及**连续时间/数值分桶后的空桶补零与线性插值（Gap-Filling）**。

### 条件聚合、近似去重（HLL）与分桶补零矩阵

| 数据库引擎 | 条件聚合惯用写法 | 近似去重函数与精度 / 内存规格 | 时间分桶惯用写法 | 数值分桶写法 | 空桶补零 / 插值方案 | 高频踩坑要点 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#aggregation) | `COUNT(*) FILTER (WHERE ...)` (9.4+) | 需扩展（如 `postgresql-hll`） | `date_bin('15 min', ts, origin)` | `width_bucket(val, min, max, n)` 或 `width_bucket(val, array_bounds)` | `generate_series(...)` + `LEFT JOIN` + `COALESCE` | `date_bin` 步长**不支持 `month`/`year` 等变长日历单位**（日历截断用 `date_trunc`） |
| [MySQL 8.4](/products/mysql/syntax/#aggregation) / [MariaDB](/products/mariadb/syntax/#aggregation) | `SUM(CASE WHEN ... THEN 1 ELSE 0 END)` | 无内置（仅精确 `COUNT(DISTINCT)`） | `FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(ts) / 900) * 900)` | `CASE WHEN` / `FLOOR(val / step) * step` | `WITH RECURSIVE` 生成时间轴 + `LEFT JOIN` | 不支持 SQL:2003 `FILTER (WHERE ...)` 子句 |
| [SQLite](/products/sqlite/syntax/#aggregation) | `COUNT(*) FILTER (WHERE ...)` (3.30+) | 无内置 | `strftime(...)` / 整数时间戳整除 | `CASE WHEN` / `CAST(val / step AS INT)` | `WITH RECURSIVE` 生成时间轴 + `LEFT JOIN` | 注意时间戳存储格式统一（ISO-8601 文本 vs Unix 秒/毫秒整数混存会导致分桶错位） |
| [DuckDB](/products/duckdb/syntax/#aggregation) | `COUNT(*) FILTER (WHERE ...)` | `approx_count_distinct(col)`（HLL，典型误差 1%–2%） | `time_bucket(INTERVAL '15 min', ts)` | `width_bucket` / `histogram(val)` / `CASE WHEN` | `generate_series` / `range` + `LEFT JOIN` | 亿级高基数列上精确 `COUNT(DISTINCT)` 内存开销远高于 HLL |
| [SQL Server](/products/mssqlserver/syntax/#aggregation) | `SUM(CASE WHEN ... THEN 1 ELSE 0 END)` | `APPROX_COUNT_DISTINCT(col)`（2019+，低内存 HLL） | `DATE_BUCKET(MINUTE, 15, ts)` (2022+) | `CASE WHEN` / 算术取整 | 递归 CTE (`OPTION (MAXRECURSION 0)`) 或 `GENERATE_SERIES` (2022+) + `LEFT JOIN` | `DATE_BUCKET` 默认对齐原点为 `1900-01-01 00:00:00`，**直接传入字符串字面量会报类型错**（须显式 `CAST`） |
| [Oracle](/products/oracle/syntax/#aggregation) | `CASE WHEN`；**23.26.1+ 支持 `FILTER (WHERE ...)`** | `APPROX_COUNT_DISTINCT` + `APPROX_COUNT_DISTINCT_DETAIL`（支持预聚合物化卷起） | `TRUNC(ts, 'HH24')` / 日期算术取整 | `WIDTH_BUCKET(val, min, max, n)` | `CONNECT BY LEVEL <= N` 生成序列 + `LEFT JOIN` | Oracle 的 `FILTER (WHERE ...)` 子句内**不支持子查询** |
| [ClickHouse](/products/clickhouse/syntax/#aggregation) | `countIf(cond)` / `sumIf(v, cond)` / `FILTER` | `uniq`（默认自适应）、`uniqHLL12`、`uniqCombined` | `toStartOfInterval(ts, INTERVAL 15 MINUTE, tz)` | `intDiv(val, step) * step` | `ORDER BY bucket WITH FILL FROM ... TO ... STEP ... INTERPOLATE (...)` | 高基数列**慎用 `uniqExact` 与 `groupArray`**，极易打爆单查询内存上限触发 OOM |
| [TimescaleDB](/products/timescaledb/syntax/#aggregation) | 继承 PG `FILTER (WHERE ...)` | `approx_count_distinct` / Toolkit `hyperloglog(32768, val)` + `rollup()` | `time_bucket('15 min', time, tz)` | 继承 PG `width_bucket` | 原生 `time_bucket_gapfill(...)` + `locf()` / `interpolate()` | `time_bucket_gapfill` 的 **`WHERE` 必须提供明确的时间上下界**；自定义起止边界不改变桶对齐原点 |
| [MongoDB](/products/mongodb/syntax/aggregation#bucket) | `$group` 内 `$sum: { $cond: [...] }` | 无原生 HLL（大集合 `$addToSet` 易爆 100MB 阶段内存） | `$dateTrunc: { date, unit, binSize, timezone }` | `$bucket`（自定义左闭右开）/ `$bucketAuto`（等频） | `$densify`（补时间/数值点）+ `$fill`（`value: 0` / `locf` / `linear`） | **`$bucket` 缺 `default` 遇越界值直接报错**；`$densify` 默认限生成 50 万条；`linear` 仅限单一且无重复值的排序键 |
| [Elasticsearch](/products/elasticsearch/syntax/#aggregation) / OpenSearch | `filter` / `filters` 桶聚合 | `cardinality`（HLL++，默认 `precision_threshold: 3000`，上限 `40000`，内存约 `c * 8 B`） | `date_histogram`（`calendar_interval` / `fixed_interval`） | `histogram` / `range` 聚合 | 默认 `min_doc_count: 0` + `extended_bounds` | `extended_bounds` **既不改变对齐原点**（须用 `offset`）**也不裁剪超界文档**（须配合外层 `range` 或 `hard_bounds`） |

### 代码对照：条件聚合、HLL 去重与原生空桶插值

```sql
-- ClickHouse：单趟条件计数 + HLL 近似去重 + WITH FILL 空桶补零与线性插值
SELECT
  toStartOfInterval(ts, INTERVAL 15 MINUTE, 'Asia/Shanghai') AS bucket,
  countIf(status >= 500) AS err_cnt,
  uniq(user_id) AS approx_uv
FROM access_log
WHERE ts >= toDateTime('2026-10-01 00:00:00', 'Asia/Shanghai')
  AND ts <  toDateTime('2026-10-01 06:00:00', 'Asia/Shanghai')
GROUP BY bucket
ORDER BY bucket ASC
  WITH FILL
  FROM toDateTime('2026-10-01 00:00:00', 'Asia/Shanghai')
  TO   toDateTime('2026-10-01 06:00:00', 'Asia/Shanghai')
  STEP INTERVAL 15 MINUTE
  INTERPOLATE (err_cnt AS 0);

-- TimescaleDB：time_bucket_gapfill 配合前向填充 locf() 与线性插值 interpolate()（WHERE 必须带上下界）
SELECT
  time_bucket_gapfill('15 min', ts) AS bucket,
  COALESCE(COUNT(*), 0) AS sample_cnt,
  locf(AVG(cpu_usage)) AS cpu_locf,
  interpolate(AVG(temp_c)) AS temp_linear
FROM device_metrics
WHERE ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
GROUP BY bucket
ORDER BY bucket;
```

```javascript
// MongoDB 5.3+：$dateTrunc 分组 → $densify 补齐缺失刻度（默认上限 50 万条）→ $fill 补零与前向填充
db.metrics.aggregate([
  { $match: { ts: { $gte: ISODate('2026-10-01T00:00:00Z'), $lt: ISODate('2026-10-01T06:00:00Z') } } },
  {
    $group: {
      _id: { $dateTrunc: { date: '$ts', unit: 'minute', binSize: 15 } },
      reqCount: { $sum: 1 },
      avgLatency: { $avg: '$latencyMs' }
    }
  },
  {
    $densify: {
      field: '_id',
      range: {
        step: 15, unit: 'minute',
        bounds: [ISODate('2026-10-01T00:00:00Z'), ISODate('2026-10-01T06:00:00Z')]
      }
    }
  },
  {
    $fill: {
      sortBy: { _id: 1 },
      output: {
        reqCount: { value: 0 },
        avgLatency: { method: 'locf' }
      }
    }
  }
]);
```

---

## 3. 关联、横向连接（LATERAL/APPLY/ASOF）与递归 CTE {#joins-cte}

跨表组合与层级遍历在不同引擎的优化器语法、物化策略和防死循环机制上差异显著：

| 数据库引擎 | `FULL OUTER JOIN` | `LATERAL` / `APPLY` / `ASOF JOIN` | CTE 物化控制与递归防环 | 高频关联与递归踩坑要点 |
| :--- | :--- | :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#joins-window) | 原生支持 | `LEFT JOIN LATERAL (...) ON TRUE` | PG12+ 单次引用默认内联，支持 `MATERIALIZED` / `NOT MATERIALIZED`；**PG14+ 原生 `CYCLE` 子句防环** | 多处引用的 CTE 默认物化可能阻断谓词下推，必要时显式标 `NOT MATERIALIZED` |
| [MySQL 8.4](/products/mysql/syntax/#joins-window) / [MariaDB](/products/mariadb/syntax/#joins-window) | **不支持**（用 `LEFT JOIN` + `UNION ALL` 反连接模拟） | MySQL 8.0.14+ 支持 `LATERAL`；MariaDB 由优化器自动下推关联派生表 | `/*+ MERGE(cte) */` / `/*+ NO_MERGE(cte) */`；必须写 `WITH RECURSIVE`，无 `CYCLE` | `LEFT JOIN` 在 `WHERE` 对右表加拒空条件会被静默简化为 `INNER JOIN`；**递归 CTE 锚点须显式 `CAST` 扩宽字符串列**防后续迭代截断 |
| [SQLite](/products/sqlite/syntax/#joins-window) | 原生支持 (3.39.0+) | **不支持通用 `LATERAL` 子查询**（仅表值函数支持横向传参） | 必须写 `WITH RECURSIVE`，无 `CYCLE` | 递归防环需手动拼接路径字符串（如 `instr(path, '/' \|\| id \|\| '/') = 0`）或限制 `depth` |
| [DuckDB](/products/duckdb/syntax/#joins-window) | 原生支持 | 支持 `LATERAL`（关键字可省略）与时序 **`ASOF [LEFT] JOIN`** | 必须写 `WITH RECURSIVE`，支持 `MATERIALIZED` | 同表自连接必须显式指定不同表别名，否则解析报错 |
| [SQL Server](/products/mssqlserver/syntax/#joins-window) | 原生支持 | `CROSS APPLY`（类 `INNER LATERAL`）/ `OUTER APPLY`（类 `LEFT LATERAL`） | **严禁写 `RECURSIVE` 关键字**；用 `OPTION (MAXRECURSION n)` 控深（默认 `100`） | 默认递归超过 100 层直接抛错中止（设 `MAXRECURSION 0` 解除上限前必须确保无环） |
| [Oracle](/products/oracle/syntax/#joins-window) | 原生支持 | 同时支持 `LATERAL` 与 `CROSS APPLY` / `OUTER APPLY` | 递归 `WITH`（**不写 `RECURSIVE`**，`CYCLE ... SET ...` 防环）及 `CONNECT BY NOCYCLE` | `CONNECT BY` 配合 `SYS_CONNECT_BY_PATH` 简洁高效，但属于 Oracle 专有语法 |
| [ClickHouse](/products/clickhouse/syntax/#joins-window) | 原生支持 | 支持 `JOIN LATERAL` 与原生高频时序 **`ASOF JOIN`** | 24.4+ 支持 `WITH RECURSIVE` | **必须把小表放 `JOIN` 右侧**（内存构建哈希表）；默认 `join_use_nulls = 0` 未命中填类型零值而非 `NULL`；无自动 Shuffle，分布式表须注意 `GLOBAL JOIN` |
| [TimescaleDB](/products/timescaledb/syntax/#joins-window) | 继承 PG | 继承 PG | 继承 PG | 关联超表（Hypertable）时务必让时间分区键参与连接或 `WHERE` 条件以触发 Chunk 裁剪 |
| [MongoDB](/products/mongodb/syntax/aggregation#lookup) | 不支持（仅左外关联 `$lookup`） | `$lookup` 内嵌 `let` + `pipeline` 子管道 | `$graphLookup`（5.1+ 支持分片集合，超 100MB 自动溢写磁盘） | `$graphLookup` **不保证输出顺序**，且受单文档 16MB BSON 上限约束 |
| [Elasticsearch](/products/elasticsearch/syntax/#joins-window) / OpenSearch | 不支持（推荐宽表反范式或应用层二次补全） | 同索引父子 `join` 字段（`has_child` / `has_parent`） | 无递归图遍历 | 父子 `join` **要求子文档必须以 `routing=<parent_id>` 写入同一分片**，且 Global Ordinals 内存与查询开销极高 |

```sql
-- PostgreSQL 14+：带原生 CYCLE 防环检测的递归 CTE
WITH RECURSIVE org_tree (id, parent_id, name, depth) AS (
  SELECT id, parent_id, name, 1
  FROM departments
  WHERE parent_id IS NULL
  UNION ALL
  SELECT d.id, d.parent_id, d.name, t.depth + 1
  FROM departments AS d
  INNER JOIN org_tree AS t ON d.parent_id = t.id
  WHERE t.depth < 20
) CYCLE id SET is_cycle USING traversal_path
SELECT id, name, depth
FROM org_tree
WHERE NOT is_cycle;

-- DuckDB / ClickHouse：ASOF JOIN 按最近邻历史报价对齐每笔成交（无需不等式相关子查询）
SELECT t.trade_id, t.symbol, t.trade_time, q.bid_price
FROM trades AS t
ASOF LEFT JOIN quotes AS q
  ON t.symbol = q.symbol AND t.trade_time >= q.quote_time;
```

---

## 4. 窗口函数、帧陷阱与分组 Top-N {#window-topn}

### 分组 Top-N 与 `IGNORE NULLS` 跨引擎能力矩阵

| 数据库引擎 | 分组 Top-N 惯用写法 | 窗口帧类型支持 | `IGNORE NULLS`（前向填充） | 窗口计算高频踩坑要点 |
| :--- | :--- | :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#joins-window) | 子查询 + `ROW_NUMBER()`；**分组 Top-1 首选 `DISTINCT ON (grp)`** | `ROWS` / `RANGE INTERVAL` / `GROUPS` / `EXCLUDE` | **PG19+ 原生支持**；PG≤18 用 `COUNT(col) OVER (...)` 分段 + `MAX` 模拟 | **默认窗口帧为 `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`**，不改帧直接调 `LAST_VALUE` 只会取到当前行！ |
| [MySQL 8.4](/products/mysql/syntax/#joins-window) / [MariaDB](/products/mariadb/syntax/#joins-window) | 派生表 + `ROW_NUMBER() OVER (...)` | `ROWS` / `RANGE` | 不支持 | 不支持 `GROUPS` 帧与 `QUALIFY` |
| [SQLite](/products/sqlite/syntax/#joins-window) | 子查询 + `ROW_NUMBER() OVER (...)` | `ROWS` / `RANGE` / `GROUPS` / `EXCLUDE` | 不支持 | 同 PG，使用 `LAST_VALUE` / `NTH_VALUE` 时必须显式声明 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` |
| [DuckDB](/products/duckdb/syntax/#joins-window) | **`QUALIFY ROW_NUMBER() OVER (...) <= 3`**；Top-1 可用 `DISTINCT ON` | `ROWS` / `RANGE INTERVAL` / `GROUPS` / `EXCLUDE` | 原生支持 `IGNORE NULLS` 及线性插值窗口函数 `fill()` | `QUALIFY` 可直接写在 `SELECT` 之后，省去一层派生表包装 |
| [SQL Server](/products/mssqlserver/syntax/#joins-window) | CTE + `ROW_NUMBER() OVER (...)`（或小基数父表配 `CROSS APPLY (SELECT TOP (3) ...)`） | `ROWS` / `RANGE`（**`RANGE` 仅限 `UNBOUNDED` 与 `CURRENT ROW`**，不支持数值/时间偏移） | **2022+ 支持**（`FIRST_VALUE` / `LAST_VALUE` / `LEAD` / `LAG`） | 滑动时间窗口不能用 `RANGE INTERVAL`，须先按时间分桶或自连接聚合 |
| [Oracle](/products/oracle/syntax/#joins-window) | **26ai+ 支持 `QUALIFY`**；旧版用子查询 + `ROW_NUMBER()`（Top-1 可用 `KEEP (DENSE_RANK FIRST ORDER BY ...)`） | `ROWS` / `RANGE`（支持 `INTERVAL` 偏移） | 原生支持 `IGNORE NULLS` | `MAX(val) KEEP (DENSE_RANK FIRST ORDER BY ts DESC)` 取组内最新值无需子查询且性能极佳 |
| [ClickHouse](/products/clickhouse/syntax/#joins-window) | **`LIMIT 3 BY category`** 或 **`QUALIFY`** | `ROWS` / `RANGE INTERVAL` / `GROUPS`、`lagInFrame` / `leadInFrame` | 不支持（可用 `anyLast` 或 `ARRAY` 函数处理） | 注意 `ORDER BY ... LIMIT n BY col` 与外层总 `LIMIT m` 的先后作用顺序 |
| [TimescaleDB](/products/timescaledb/syntax/#joins-window) | **`DISTINCT ON (device_id)`（SkipScan 加速 ≥26×）** | 继承 PG | 继承 PG（超表采样另可用 `locf()`） | 在 `(device_id, ts DESC)` B-tree 索引上查每台设备最新一条记录时，SkipScan 直接跳块定位而无需扫全索引 |
| [MongoDB](/products/mongodb/syntax/aggregation#window) | 分组 Top-N 首选 `$group` + **`$topN`**；复杂滑动窗口用 `$setWindowFields` | `$setWindowFields` 支持 `documents`（行偏移）与 `range`（数值/时间偏移） | `$setWindowFields` 内支持 `$locf` 与 `$linearFill`（5.2+/5.3+） | **`$setWindowFields` 不保证最终文档输出顺序**，展示前必须在下游显式追加 `$sort` |
| [Elasticsearch](/products/elasticsearch/syntax/#joins-window) / OpenSearch | `terms` 嵌套 **`top_hits`** 子聚合；顶层去重 Top-1 改用字段折叠 **`collapse`** | 无 SQL 窗口帧（桶间差分/移动均线用 `derivative` / `moving_fn` 管道聚合） | 管道聚合 `gap_policy: "skip"` / `"insert_zeros"` | `top_hits` 默认每桶返 3 条，**无法直接用于外层 `terms` 桶排序**且不支持 `rescore` |

```sql
-- 1. DuckDB / ClickHouse / Oracle 26ai+：用 QUALIFY 一步完成分组 Top-3
SELECT category, product_id, revenue
FROM sales_summary
QUALIFY ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, product_id ASC) <= 3;

-- 2. ClickHouse 专有极简语法：每个 category 取收入最高的前 3 行
SELECT category, product_id, revenue
FROM sales_summary
ORDER BY revenue DESC, product_id ASC
LIMIT 3 BY category;

-- 3. PostgreSQL ≤18（尚无原生 IGNORE NULLS 时）：用非空计数分段 + 窗口 MAX 模拟前向填充（LOCF）
WITH grp AS (
  SELECT
    ts, raw_val,
    COUNT(raw_val) OVER (ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS seg_id
  FROM sensor_stream
)
SELECT
  ts, raw_val,
  MAX(raw_val) OVER (PARTITION BY seg_id) AS filled_val
FROM grp
ORDER BY ts;
```

---

## 5. JSON 提取、保留空数组展开与同元素多条件匹配 {#json-arrays}

处理半结构化文档与对象数组时有两大核心守则：**展开数组做左连接统计时别意外丢掉空数组父行**，以及**多属性联合过滤对象数组时严防跨元素误匹配**（索引结构选型详见 [索引、搜索与 JSON](/matrix/indexes-json)）。

| 数据库引擎 | JSON 提取与保留空数组展开写法 | 对象数组多条件**同元素**匹配与加速索引 |
| :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#json-upsert-fts) | `col->>'k'`；`LEFT JOIN LATERAL jsonb_array_elements(col->'items') ON TRUE`（PG17+ 支持标准 `JSON_TABLE`） | `data @? '$.items[*] ? (@.qty > 5 && @.price < 100)'`；GIN 索引优先建 `jsonb_path_ops`（**注意 `->>` 与 `jsonb_path_exists()` 函数形式不走 GIN 索引**，须用 `@>` / `@?` / `@@` 操作符） |
| [MySQL 8.4](/products/mysql/syntax/#json-upsert-fts) / [MariaDB](/products/mariadb/syntax/#json-upsert-fts) | `col->>'$.a'`；`LEFT JOIN JSON_TABLE(col, '$.items[*]' COLUMNS (...)) AS jt ON TRUE` | 多值索引 `CREATE INDEX idx ON t ((CAST(tags AS CHAR(32) ARRAY)))`（**建索引为 `ALGORITHM=COPY` 锁表重建**）配合 `MEMBER OF` (`ref`) / `JSON_CONTAINS` / `JSON_OVERLAPS`；复杂对象数组用 `JSON_TABLE` 同行过滤 |
| [SQLite](/products/sqlite/syntax/#json-upsert-fts) | `col->>'$.a'`（**3.45+ 新增二进制 `JSONB`，但字节格式与 PG 不兼容**）；`LEFT JOIN json_each(col, '$.items')` | 标量用表达式索引；对象数组通过 `EXISTS (SELECT 1 FROM json_each(t.col, '$.items') WHERE value->>'$.qty' > 5 AND value->>'$.price' < 100)` |
| [DuckDB](/products/duckdb/syntax/#json-upsert-fts) | `col->>'$.a'`；原生 `LIST`/`STRUCT` 用 `LEFT JOIN LATERAL UNNEST(arr) AS u(v) ON TRUE` | 列表高阶函数 `list_any(items, x -> x.qty > 5 AND x.price < 100)` 或 `UNNEST` 过滤 |
| [SQL Server](/products/mssqlserver/syntax/#json-upsert-fts) | `JSON_VALUE(col, '$.a')`；`OUTER APPLY OPENJSON(col, '$.items') WITH (...)` | **SQL Server 2025 新增原生二进制 `json` 类型 + `CREATE JSON INDEX`**（表须有聚集主键），加速 `JSON_VALUE` / `JSON_CONTAINS`；同元素多条件用 `CROSS APPLY OPENJSON(...) WITH (...)` |
| [Oracle](/products/oracle/syntax/#json-upsert-fts) | 原生二进制 `JSON` (21c+) + `JSON_VALUE`；`LEFT OUTER JOIN JSON_TABLE(col, '$.items[*]' COLUMNS (...)) ON 1=1` | `JSON_EXISTS(col, '$.items[*]?(@.qty > 5 && @.price < 100)')` 配合多值 JSON 索引或 JSON Search Index |
| [ClickHouse](/products/clickhouse/syntax/#json-upsert-fts) | **25.3+ 新版列式 `JSON` 类型生产就绪**（直接 `data.a.b` 子列读取）；**`LEFT ARRAY JOIN items`**（注意空数组父行对应的展开列填类型默认值 `0` / `''`） | 原生数组高阶函数 `arrayExists(x -> x.qty > 5 AND x.price < 100, items)` |
| [MongoDB](/products/mongodb/syntax/mql#arrays) | 点路径 `'a.b'`；聚合用 `{ $unwind: { path: '$items', preserveNullAndEmptyArrays: true } }` | **必须用 `items: { $elemMatch: { qty: { $gt: 5 }, price: { $lt: 100 } } }`**；Multikey 复合索引**最多只允许包含 1 个数组字段**，且多键索引不可作为分片键前缀 |
| [Elasticsearch](/products/elasticsearch/syntax/#json-upsert-fts) / OpenSearch | 原生 JSON；脚本或 `_source` 读取 | 对象数组**必须显式映射 `"type": "nested"`** 并用 `nested` 查询防止扁平化错配（默认上限 50 个 `nested` 映射、单文档 10,000 个嵌套对象）；高动态任意键值属性改用 `"type": "flattened"` |

```sql
-- PostgreSQL：必须使用 @? 操作符（而非 jsonb_path_exists 函数）才能命中 jsonb_path_ops GIN 索引！
CREATE INDEX idx_orders_data_gin ON orders USING GIN (data jsonb_path_ops);

SELECT id
FROM orders
WHERE data @? '$.items[*] ? (@.qty > 5 && @.price < 100)';
```

---

## 6. 幂等写入（UPSERT）、原子返回行与 JSON 局部更新 {#upsert}

| 数据库引擎 | UPSERT 惯用写法与高并发 / 边界禁忌 | 原子返回写入/修改行 & JSON 局部更新 |
| :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#json-upsert-fts) | `INSERT ... ON CONFLICT (k) DO UPDATE SET ...`（底层推测插入失败不产生死元组；**批量 Upsert 前先按冲突键排序**防止交叉行锁死锁） | `RETURNING *`（PG17 `MERGE` 支持 `RETURNING`；**PG18 支持 `RETURNING OLD.*, NEW.*`**）；JSONB 局部更新优先用 `jsonb_set_lax(..., 'return_target')` 防止传入 SQL `NULL` 意外把整列置空 |
| [MySQL 8.4](/products/mysql/syntax/#json-upsert-fts) / [MariaDB](/products/mariadb/syntax/#json-upsert-fts) | `INSERT INTO t VALUES (...) AS new ON DUPLICATE KEY UPDATE c = new.c`（`VALUES(c)` 已弃用；**冲突更新时受影响行数返回 `2`，且仍会消耗并跳过自增 ID**） | **MySQL 8.4 不支持 `RETURNING`**（MariaDB 支持 `INSERT / REPLACE / DELETE ... RETURNING`）；`UPDATE t SET doc = JSON_SET(doc, '$.k', 'v')` 在同列原位满足空间条件时自动执行二进制局部更新 |
| [SQLite](/products/sqlite/syntax/#json-upsert-fts) | `INSERT ... ON CONFLICT(k) DO UPDATE SET ...`（**严禁把 `INSERT OR REPLACE` 当更新用**：它会先 `DELETE` 旧行再重插，改变隐式 `rowid` 并误触 `ON DELETE CASCADE` 外键级联删除！） | 3.35+ 原生支持 `RETURNING *`；局部修改使用 `json_set` / `jsonb_set` |
| [DuckDB](/products/duckdb/syntax/#json-upsert-fts) | `INSERT ... ON CONFLICT (k) DO UPDATE` 或标准 `MERGE INTO`（`MERGE` 不强制目标表声明主键约束） | 支持 `RETURNING *`，且 **`MERGE INTO ... RETURNING merge_action, *`** 可直接区分每行实际执行的 `'INSERT'` / `'UPDATE'` / `'DELETE'` |
| [SQL Server](/products/mssqlserver/syntax/#json-upsert-fts) | `MERGE INTO t WITH (HOLDLOCK) AS tgt USING ...`（**高并发单键/批量 Upsert 必须加 `WITH (HOLDLOCK)` / `SERIALIZABLE` 提示**，否则 `WHEN NOT MATCHED` 竞态下仍会报主键冲突双插！） | `OUTPUT $action, INSERTED.*, DELETED.*`；SQL Server 2025 原生 `json` 类型新增 `.modify()` 原地局部更新方法（旧版 `nvarchar` 用 `JSON_MODIFY`） |
| [Oracle](/products/oracle/syntax/#json-upsert-fts) | `MERGE INTO tgt USING src ON (tgt.k = src.k) WHEN MATCHED THEN UPDATE ... WHEN NOT MATCHED THEN INSERT ...`（**禁止在 `UPDATE` 中修改 `ON` 连接列**；`src` 若有重复关联键直接报 `ORA-30926`） | 单行 `RETURNING ... INTO`；**Oracle 23ai+ 正式支持 `MERGE ... RETURNING` 及 `OLD`/`NEW` 引用**；JSON 局部修改推荐声明式 `JSON_TRANSFORM` |
| [ClickHouse](/products/clickhouse/syntax/#json-upsert-fts) | 非事务型行级 Upsert：采用 **`ReplacingMergeTree(ver, is_deleted)`** 按 `ORDER BY` 排序键在后台异步合并去重；强一致去重读加 `SELECT ... FROM t FINAL` 或用 `argMax(col, ver)` 聚合 | 无 OLTP `RETURNING`；**`ORDER BY` 主键列绝对不可变**，若业务属性变更而写了新排序键值，旧行永远不会被去重合并 |
| [MongoDB](/products/mongodb/syntax/mql#write-upsert) | `updateOne(filter, update, { upsert: true })`（**必须建唯一索引兜底**；若 `filter` 含范围或非唯一条件，并发下仍可能抛 **`E11000` 重复键异常**，客户端应捕获并重试 1 次；可选唯一键用 Partial Unique Index） | `findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' })`；原子修改 `$set` / `$setOnInsert` / `$inc` / `$push` / `$addToSet` |
| [Elasticsearch](/products/elasticsearch/syntax/#json-upsert-fts) / OpenSearch | `POST /idx/_update/<id>` 配 `"doc_as_upsert": true` 或 `"scripted_upsert": true`；并发防覆盖必须携带乐观锁参数 `?if_seq_no=X&if_primary_term=Y` | **`doc` 与 `script` 同时传入时 `doc` 会被静默忽略**；`_update` 的 `doc_as_upsert` **不会触发默认/指定 Ingest Pipeline** |

```sql
--PostgreSQL 18：利用 RETURNING OLD/NEW 一次拿到变更前后对照，并用 jsonb_set_lax 防止 NULL 抹空整列
INSERT INTO tenant_configs (tenant_id, settings, updated_at)
VALUES (1001, '{"theme":"dark","quota":50}'::jsonb, now())
ON CONFLICT (tenant_id) DO UPDATE
SET settings = jsonb_set_lax(tenant_configs.settings, '{quota}', to_jsonb(EXCLUDED.settings->'quota'), true, 'return_target'),
    updated_at = EXCLUDED.updated_at
RETURNING OLD.settings AS prev_settings, NEW.settings AS curr_settings;

-- SQLite：正确使用 ON CONFLICT DO UPDATE（绝不用 INSERT OR REPLACE，保留原 rowid 与子表外键关联）
INSERT INTO user_quotas (user_id, used_bytes)
VALUES (42, 1024)
ON CONFLICT(user_id) DO UPDATE
SET used_bytes = user_quotas.used_bytes + excluded.used_bytes
RETURNING user_id, used_bytes;
```

---

## 7. 模糊匹配、正则与全文检索（含中文分词要点） {#text-search}

| 数据库引擎 | 前缀 / 子串 / 正则索引规则 | 内置全文检索与中日韩（CJK）配置红线 |
| :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#json-upsert-fts) | 非 `C` 排序规则（如 `en_US.UTF-8`）下前缀 `LIKE 'abc%'` **不走默认 B-tree**，须建 `varchar_pattern_ops` / `text_pattern_ops`；任意子串 `%abc%` 与正则 `~` 建 `pg_trgm` (`gin_trgm_ops`) | `tsvector` + `tsquery` 配 GIN 索引；内置分词按空白切词，中文全文需安装 `pg_jieba` / `zhparser` 或退回 `pg_trgm` 三元组匹配 |
| [MySQL 8.4](/products/mysql/syntax/#json-upsert-fts) / [MariaDB](/products/mariadb/syntax/#json-upsert-fts) | 左前缀 `LIKE 'abc%'` 走 B+Tree；`REGEXP_LIKE` 不走普通索引 | InnoDB `FULLTEXT` 默认按空格切词，**中文必须显式声明 `WITH PARSER ngram`**（默认 `ngram_token_size = 2`）；修改分词长度须重启实例并重建索引，且新增数据**仅在事务提交后**才进入全文索引可见 |
| [SQLite](/products/sqlite/syntax/#json-upsert-fts) | `LIKE` 默认大小写不敏感，因此左前缀 `LIKE 'abc%'` 仅在列/索引声明 `COLLATE NOCASE`（或开启 `case_sensitive_like`）时才能走 B-tree | 使用虚拟表扩展 **FTS5**；无外置中文分词器时配置 `tokenize = 'trigram'` 即可加速任意 ≥3 字符的中文子串 `LIKE` / `GLOB` / `MATCH`（**<3 字词项会回退全表扫描**） |
| [DuckDB](/products/duckdb/syntax/#json-upsert-fts) | 向量化字符串扫描极快（`prefix()` / `contains()` / `ILIKE` / `regexp_matches()`） | 官方 `fts` 扩展基于宏构建 BM25 倒排表，适合静态或批次刷新的分析数据集检索 |
| [SQL Server](/products/mssqlserver/syntax/#json-upsert-fts) | 左前缀 `LIKE 'abc%'` 走索引；**SQL Server 2025 原生 `REGEXP_LIKE` 默认始终区分大小写**（除非传 `'i'` 标志，不跟随列 `CI` 排序规则） | Full-Text Search **要求基表必须拥有单列、非空、唯一的 `KEY INDEX`**，每张表限建 1 个全文索引，索引为后台异步填充（非事务强同步），且不支持前导通配 `'*abc'` |
| [Oracle](/products/oracle/syntax/#json-upsert-fts) | 左前缀 `LIKE 'abc%'` 走 B-tree；`REGEXP_LIKE` 需函数索引或全文索引配合 | Oracle Text `INDEXTYPE IS CTXSYS.CONTEXT`：中文首选词法分析器 **`CHINESE_LEXER`**（或 `CHINESE_VGRAM_LEXER`），多语种混合用 `WORLD_LEXER`；**默认提交后不自动刷新倒排表，必须配置 `SYNC (ON COMMIT)` 或定时调 `CTX_DDL.SYNC_INDEX`** |
| [ClickHouse](/products/clickhouse/syntax/#json-upsert-fts) | `NOT ILIKE` / 否定正则**不走跳数索引** | **ClickHouse 26.2+ 倒排 `text` 索引正式 GA**（替代逐步弃用的 `ngrambf_v1` / `tokenbf_v1` 布隆跳数索引），配合 **`hasAllTokens(col, '...')`** / **`hasAnyTokens`** 实现词项级精准剪枝 |
| [MongoDB](/products/mongodb/syntax/mql#text) | **`$regex` 完全不感知集合或索引的 Collation**；仅区分大小写且带 `^` 左锚定的 `/^abc/` 可走 B-tree 区间扫描 | 传统 `$text` 每集合限 1 个且不支持中文细粒度分词；官方主推基于 Apache Lucene 的 **`$search`（MongoDB Search）**，现已同时覆盖 Atlas 与自托管社区版部署 |
| [Elasticsearch](/products/elasticsearch/syntax/#json-upsert-fts) / OpenSearch | 高基数日志/路径的前导通配 `*abc*` 或正则检索，严禁在普通 `keyword` 上硬扫，**应映射专用 `"type": "wildcard"` 字段**（底层 3-gram + 二值校验） | 全文检索映射 `"type": "text"`（中文配 `ik_max_word` / `ik_smart` 或 `smartcn`）并用 `match` / `multi_match` 计算 BM25；不参与打分的精确状态/租户条件**必须放进 `bool.filter` 查 `keyword`** 以复用 Roaring Bitmap 缓存 |

---

## 8. 执行计划黄金命令与调优红线 {#explain}

排查慢查询必须区分**静态预估计划**（不执行语句，仅看优化器猜的代价）与**实际执行剖析**（真实运行语句，采集算子级实际行数、缓存命中与物理 I/O）。

| 数据库引擎 | 查看预估计划（不执行） | 查看实际执行计划与耗时（黄金命令） | 核心关注指标与诊断红线 | 实测避坑注意事项 |
| :--- | :--- | :--- | :--- | :--- |
| [PostgreSQL](/products/postgresql/syntax/#explain) / [TimescaleDB](/products/timescaledb/syntax/#explain) | `EXPLAIN <sql>`；参数化通用计划用 `EXPLAIN (GENERIC_PLAN)` (PG16+) | `EXPLAIN (ANALYZE, BUFFERS, VERBOSE) <sql>`（**PG18 起 `ANALYZE` 默认自动附带 `BUFFERS`**） | 预估 `rows` vs `actual rows * loops` 数量级偏差；`Index Cond` vs `Rows Removed by Filter`；`Buffers: shared hit` vs `read` 及 `temp read/written`（`work_mem` 落盘溢写）；TimescaleDB 关注裁剪后剩余 Chunk 数 | **`ANALYZE` 会真实执行写操作，DML 必包在 `BEGIN; EXPLAIN ANALYZE ...; ROLLBACK;` 中**；百万次 Nested Loop 测行数偏差时加 `TIMING OFF`（实测样本见 [PG 示例数据操作](/products/postgresql/sample-data-ops) 与 [TimescaleDB 示例数据操作](/products/timescaledb/sample-data-ops)） |
| [MySQL 8.0 / 8.4](/products/mysql/syntax/#explain) | `EXPLAIN <sql>` / `EXPLAIN FORMAT=JSON <sql>` | `EXPLAIN ANALYZE <sql>`（8.0.18+ 默认输出 `TREE`，新版支持 `FORMAT=JSON`） | `type`（`system`/`const`/`eq_ref`/`ref`/`range` 正常，`index`/`ALL` 警报）；**`key_len` 核验复合索引实际命中的最左前缀列数**；实测扫描行 vs 产出行；`Using temporary` / `Using filesort` | 线上定位全局慢 SQL 优先查 Performance Schema `events_statements_summary_by_digest`（实测样本见 [MySQL 示例数据操作](/products/mysql/sample-data-ops)） |
| [MariaDB](/products/mariadb/syntax/#explain) | `EXPLAIN <sql>` / `EXPLAIN FORMAT=JSON <sql>` | **`ANALYZE FORMAT=JSON <sql>`（注意前面没有 `EXPLAIN` 关键字！）** | `r_rows`（实际扫描行）vs `rows`（预估行）、`r_filtered`（实际过滤保留率）、`r_loops`、`r_total_time_ms`、`r_buffer_size`、InnoDB `pages_read_time_ms` | MariaDB 官方标准实测语句是独立动词 `ANALYZE <stmt>`，与 MySQL 8 的 `EXPLAIN ANALYZE` 语法不同（实测样本见 [MariaDB 示例数据操作](/products/mariadb/sample-data-ops)） |
| [SQLite](/products/sqlite/syntax/#explain) | `EXPLAIN QUERY PLAN <sql>` | 无内置算子级 `EXPLAIN ANALYZE`（CLI 配合 `.timer on` 与 `.eqp full` 观察） | 是否出现全表 `SCAN table`、是否命中 `SEARCH table USING [COVERING] INDEX`、是否出现 `USE TEMP B-TREE FOR ORDER BY / GROUP BY` | **单写 `EXPLAIN <sql>` 输出的是 VDBE 虚拟机底层字节码指令**，排查索引必须写 `EXPLAIN QUERY PLAN`（实测样本见 [SQLite 示例数据操作](/products/sqlite/sample-data-ops)） |
| [DuckDB](/products/duckdb/syntax/#explain) | `EXPLAIN <sql>` | `EXPLAIN ANALYZE <sql>` | 向量化流水线各算子的实测 CPU 耗时占比、基数变化（Rows）、Parquet/列存 Zonemap 行组跳过率与 Hash Join 构建侧大小 | `EXPLAIN ANALYZE` 会真实执行查询，输出树状各算子精确行数与耗时（实测样本见 [DuckDB 示例数据操作](/products/duckdb/sample-data-ops)） |
| [SQL Server](/products/mssqlserver/syntax/#explain) | `SET SHOWPLAN_XML ON;`（开启后语句不真实执行） | `SET STATISTICS IO, TIME ON;` 配合 `SET STATISTICS XML ON;` | **`logical reads`（逻辑读 8KB 页数，比毫秒耗时更稳定反映查询代价）**、`Index Seek` vs `Index/Table Scan`、Key Lookup 回表次数、估算行数 vs 实际行数（引发 Memory Grant 过大或 TempDB Spill） | 会话测试完毕**务必执行 `SET STATISTICS XML OFF; SET SHOWPLAN_XML OFF;`**，防止后续业务语句被拦截或返回庞大 XML 结果集（实测样本见 [SQL Server 示例数据操作](/products/mssqlserver/sample-data-ops)） |
| [Oracle](/products/oracle/syntax/#explain) | `EXPLAIN PLAN FOR <sql>;` 后查 `SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY());` | 语句加提示 `SELECT /*+ GATHER_PLAN_STATISTICS */ ...` 执行后，查 `DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST +outline +peeked_binds')` | **`E-Rows`（预估）vs `A-Rows`（实际）**、`Buffers`（一致性读）、`Reads`（物理读）、`+outline`（确认 `LEADING` 连接顺序与 Join 方式）、`+peeked_binds`（排查绑定变量窥探导致计划走偏） | `EXPLAIN PLAN FOR` 不窥探真实绑定变量类型与值，常常与游标缓存中的真实执行计划不一致；查 `DISPLAY_CURSOR` 需 `V$SQL` / `V$SQL_PLAN_STATISTICS_ALL` 权限（实测样本见 [Oracle 示例数据操作](/products/oracle/sample-data-ops)） |
| [ClickHouse](/products/clickhouse/syntax/#explain) | `EXPLAIN PLAN indexes = 1 <sql>`；并行度看 `EXPLAIN PIPELINE` | `EXPLAIN ANALYZE <sql>` + 查 `system.query_log`（按 `normalized_query_hash` 聚合 P95/P99） | 主键与跳数索引剪枝前后的 `Parts` 与 **`Granules`（默认 8,192 行/颗粒）**；`ProfileEvents` 中的 `SelectedMarks`、`ReadCompressedBytes`、`MemoryTracker` 峰值内存；JOIN 基数 `q-error` | **ClickHouse ≥25.9 核对静态索引剪枝时，须附带 `SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0`**（实测样本见 [ClickHouse 示例数据操作](/products/clickhouse/sample-data-ops)） |
| [MongoDB](/products/mongodb/sample-data-ops) | `db.col.find(...).explain('queryPlanner')`（默认模式，不执行取数） | `db.col.find(...).explain('executionStats')`（对比备选计划用 `'allPlansExecution'`） | `COLLSCAN` vs `IXSCAN` / `EXPRESS_IXSCAN`；是否出现内存 `SORT`；**`totalDocsExamined == 0` 且无 `FETCH` 阶段代表命中覆盖索引（`PROJECTION_COVERED`）**；MongoDB 8.3+ 新增 `peakTrackedMemBytes` | 在 MongoDB 中对 `update` / `delete` / `findAndModify` 调用 `explain('executionStats')` **仅模拟评估计划，不会真正落盘修改数据**（可在 [MongoDB 示例数据操作](/products/mongodb/sample-data-ops) 查看容器实测 JSON 计划） |
| [Elasticsearch](/products/elasticsearch/syntax/#explain) / [OpenSearch](/products/opensearch/syntax/#explain) | 无独立静态预估计划（可用 `_validate/query?rewrite=true` 查看底层 Lucene 改写结果） | 查询请求体顶层加入 `"profile": true`（URL 附 `?human=true`） | 各分片 `query` 的 `time_in_nanos` 与 `breakdown`（`create_weight` / `next_doc` / `advance`）、被剪枝分片的 `MatchNoDocsQuery`、kNN 向量 `rewrite_time`、`collector` 与 `aggregations` 耗时拆分 | **Profile 采集开销极大，且统计范围不含协调节点归并、取 `_source`（Fetch 阶段）与网络传输耗时**，严禁生产常开；压测对标前调用 `POST /<idx>/_cache/clear` 排除请求/分片缓存干扰（实测样本见 [Elasticsearch 示例数据操作](/products/elasticsearch/sample-data-ops) 与 [OpenSearch 示例数据操作](/products/opensearch/sample-data-ops)） |

迁移或调优时，必须使用真实数据量级、真实绑定参数类型以及生产一致的排序规则（Collation）执行上述黄金命令：协议兼容、语法通过解析与执行器走对索引是三件完全不同的事。

---

## 9. 全部 22 款数据库专章与实测工作台导航 {#all-21-engines}

除上表 10 类基础方言外，本站在浏览器本地数据库（无头 Chrome 实测 IndexedDB / OPFS）、分布式 NewSQL、时序 Flux、图数据库 Cypher、内存键值与分布式宽列 CQL 上亦提供完整的 5 维语法手册与实测工作台（**22 / 22 款数据库全目录 100% 覆盖**）：

| 阵营与数据模型 | 数据库引擎 | 查询语言 | 实测剖析方式 | 语法专章 | 实测工作台 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 浏览器与 Local-First | Browser Database (IndexedDB 3.0 & OPFS) | JavaScript (Web API) | 无头 Chrome 游标键扫描计数 + Worker OPFS 耗时 | [常用查询语法](/products/browser/syntax/) | [示例数据操作](/products/browser/sample-data-ops) |
| 单机与企业关系型 | PostgreSQL 18 | SQL | `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` | [常用查询语法](/products/postgresql/syntax/) | [示例数据操作](/products/postgresql/sample-data-ops) |
| 单机与企业关系型 | MySQL 8.4 LTS | SQL | `EXPLAIN ANALYZE` | [常用查询语法](/products/mysql/syntax/) | [示例数据操作](/products/mysql/sample-data-ops) |
| 单机与企业关系型 | MariaDB 11.8 LTS | SQL | `ANALYZE FORMAT=JSON` | [常用查询语法](/products/mariadb/syntax/) | [示例数据操作](/products/mariadb/sample-data-ops) |
| 单机与企业关系型 | SQL Server 2022 / 2025 | T-SQL | `SET STATISTICS IO, TIME, XML ON` | [常用查询语法](/products/mssqlserver/syntax/) | [示例数据操作](/products/mssqlserver/sample-data-ops) |
| 单机与企业关系型 | Oracle AI Database 26ai | SQL / PL/SQL | `DBMS_XPLAN.DISPLAY_CURSOR('ALLSTATS LAST')` | [常用查询语法](/products/oracle/syntax/) | [示例数据操作](/products/oracle/sample-data-ops) |
| 分布式 NewSQL | TiDB 8.5 LTS | SQL (MySQL 协议) | `EXPLAIN ANALYZE` (`actRows` / `cop[tikv]`) | [常用查询语法](/products/tidb/syntax/) | [示例数据操作](/products/tidb/sample-data-ops) |
| 分布式 NewSQL | CockroachDB 25.2 | SQL (PG 协议) | `EXPLAIN ANALYZE` (KV Spans) | [常用查询语法](/products/cockroachdb/syntax/) | [示例数据操作](/products/cockroachdb/sample-data-ops) |
| 嵌入式与分析 OLAP | SQLite 3 | SQL | `EXPLAIN QUERY PLAN` | [常用查询语法](/products/sqlite/syntax/) | [示例数据操作](/products/sqlite/sample-data-ops) |
| 嵌入式与分析 OLAP | DuckDB 2.0 | SQL | `EXPLAIN ANALYZE` | [常用查询语法](/products/duckdb/syntax/) | [示例数据操作](/products/duckdb/sample-data-ops) |
| 嵌入式与分析 OLAP | ClickHouse 25.8 | SQL | `EXPLAIN PLAN indexes = 1` + `query_log` | [常用查询语法](/products/clickhouse/syntax/) | [示例数据操作](/products/clickhouse/sample-data-ops) |
| 时序数据库 (TSDB) | TimescaleDB 2.21 | SQL (PG 扩展) | `EXPLAIN (ANALYZE, BUFFERS)` (Chunk 裁剪) | [常用查询语法](/products/timescaledb/syntax/) | [示例数据操作](/products/timescaledb/sample-data-ops) |
| 时序数据库 (TSDB) | InfluxDB 2.7 | Flux | `import "profiler"` (`query` + `operator`) | [常用查询语法](/products/influxdb/syntax/) | [示例数据操作](/products/influxdb/sample-data-ops) |
| 文档数据库 | MongoDB 8.0 | MQL / 聚合管道 | `explain('executionStats')` | [语法总览](/products/mongodb/syntax/) | [示例数据操作](/products/mongodb/sample-data-ops) |
| 文档数据库 | Apache CouchDB 3.5 | Mango JSON / MapReduce | `/_explain` + `execution_stats: true` | [常用查询语法](/products/couchdb/syntax/) | [示例数据操作](/products/couchdb/sample-data-ops) |
| 搜索与倒排分析 | Elasticsearch 9.1 | REST JSON DSL | `"profile": true` (Lucene 算子微秒分解) | [常用查询语法](/products/elasticsearch/syntax/) | [示例数据操作](/products/elasticsearch/sample-data-ops) |
| 搜索与倒排分析 | OpenSearch 3.2 | REST JSON DSL | `"profile": true` (含 `flat_object`) | [常用查询语法](/products/opensearch/syntax/) | [示例数据操作](/products/opensearch/sample-data-ops) |
| 原生图数据库 | Neo4j 2025.08 | Cypher 5 | `PROFILE` (`DB Hits` 算子树) | [常用查询语法](/products/neo4j/syntax/) | [示例数据操作](/products/neo4j/sample-data-ops) |
| 内存键值与多结构 | Redis 8.2 | CLI 命令 / JSONPath / Lua | `SLOWLOG` (µs) + `OBJECT ENCODING` | [常用查询语法](/products/redis/syntax/) | [示例数据操作](/products/redis/sample-data-ops) |
| 内存键值与多结构 | Valkey 9.0 | CLI 命令 (含 `HEXPIRE`) | `COMMANDLOG SLOW` (µs) + `MEMORY USAGE` | [常用查询语法](/products/valkey/syntax/) | [示例数据操作](/products/valkey/sample-data-ops) |
| 分布式宽列存储 | Apache Cassandra 5.0 | CQL (含 SAI 索引) | `TRACING ON` (协调与存储微秒轨迹) | [常用查询语法](/products/cassandra/syntax/) | [示例数据操作](/products/cassandra/sample-data-ops) |
| 分布式宽列存储 | ScyllaDB 2025.2 | CQL (含 `BYPASS CACHE`) | `TRACING ON` (`[shard 0]` 核级轨迹) | [常用查询语法](/products/scylladb/syntax/) | [示例数据操作](/products/scylladb/sample-data-ops) |

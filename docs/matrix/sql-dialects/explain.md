# 执行计划黄金命令与性能诊断红线

排查慢查询必须严格区分**静态预估计划**（不执行语句，仅查看优化器估算代价）与**真实执行剖析**（实际运行语句，采集算子级真实行数、缓存命中与物理 I/O）。

::: warning 生产排查两条铁律
1. **写操作（DML）防误改**：在 PostgreSQL、MySQL、MariaDB、DuckDB 中，`EXPLAIN ANALYZE` / `ANALYZE` 会**真实执行写入**，测试 `INSERT` / `UPDATE` / `DELETE` 时务必包在 `BEGIN; ...; ROLLBACK;` 事务中。相反，MongoDB 对写操作调用 `.explain('executionStats')` 仅模拟评估计划，不会真正落盘。
2. **用真实量级与参数类型测试**：协议兼容、语法通过解析与执行器命中索引是三件完全不同的事，务必保持真实数据分布、绑定参数类型与排序规则（Collation）一致。
:::

## 1. 各引擎真实剖析黄金命令对照

::: code-group
```sql [PostgreSQL / TimescaleDB]
-- PG18 起 ANALYZE 默认自动附带 BUFFERS；参数化通用计划用 EXPLAIN (GENERIC_PLAN)
EXPLAIN (ANALYZE, BUFFERS, VERBOSE)
SELECT ...;
```

```sql [MySQL 8.4]
-- MySQL 8.0.18+ / 8.4：
EXPLAIN ANALYZE SELECT ...;
```

```sql [MariaDB]
-- MariaDB（注意前面没有 EXPLAIN 关键字！）：
ANALYZE FORMAT=JSON SELECT ...;
```

```sql [SQLite]
-- SQLite：裸 EXPLAIN 输出的是 VDBE 字节码，排查索引必须写 EXPLAIN QUERY PLAN
EXPLAIN QUERY PLAN SELECT ...;
```

```sql [DuckDB]
-- DuckDB：输出向量化算子树精确行数与耗时
EXPLAIN ANALYZE SELECT ...;
```

```sql [SQL Server]
-- 开启逻辑读、耗时与实际执行计划 XML（测试完务必 OFF！）
SET STATISTICS IO, TIME ON;
SET STATISTICS XML ON;
SELECT ...;
SET STATISTICS XML OFF;
SET STATISTICS IO, TIME OFF;
```

```sql [Oracle]
-- EXPLAIN PLAN FOR 不窥探绑定变量，实测必须用 GATHER_PLAN_STATISTICS + DISPLAY_CURSOR
SELECT /*+ GATHER_PLAN_STATISTICS */ ...;
SELECT * FROM TABLE(
  DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST +outline +peeked_binds')
);
```

```sql [ClickHouse]
-- 核对静态主键/跳数索引剪枝（25.9+ 需关缓存防干扰）
EXPLAIN PLAN indexes = 1
SELECT ...
SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0;

-- 真实执行与系统慢日志 P95/P99
EXPLAIN ANALYZE SELECT ...;
```

```javascript [MongoDB]
// 不执行取数：.explain('queryPlanner')
// 真实剖析：.explain('executionStats')（对比备选计划用 'allPlansExecution'）
db.movies.find({ year: 2015 }).sort({ 'imdb.rating': -1 }).limit(10).explain('executionStats');
```

```json [Elasticsearch / OpenSearch]
// 仅限排查期临时使用（URL 附 ?human=true），严禁生产常开
{
  "profile": true,
  "query": { "match": { "title": "space" } }
}
```
:::

---

## 2. 分引擎核心关注指标与避坑要点

### PostgreSQL & TimescaleDB
- **关键指标**：预估 `rows` vs `actual rows * loops` 数量级偏差；`Index Cond` vs `Rows Removed by Filter`；`Buffers: shared hit` vs `read` 及 `temp read/written`（`work_mem` 落盘溢写）；TimescaleDB 重点核验裁剪后剩余的 Chunk 数量。
- **避坑**：百万次 Nested Loop 仅测行数偏差时可加 `TIMING OFF` 降低计时开销。
- **入口**：[PostgreSQL 专章](/products/postgresql/syntax/explain#explain) · [PG 实测](/products/postgresql/sample-data-ops) · [TimescaleDB 专章](/products/timescaledb/syntax/explain#explain) · [TimescaleDB 实测](/products/timescaledb/sample-data-ops)

### MySQL 8.4 & MariaDB
- **MySQL 关键指标**：`type`（`system` / `const` / `eq_ref` / `ref` / `range` 正常，`index` / `ALL` 警报）；**`key_len` 核验复合索引实际命中的最左前缀列数**；`Using temporary` / `Using filesort`。线上全局慢 SQL 优先查 Performance Schema `events_statements_summary_by_digest`。
- **MariaDB 关键指标**：`ANALYZE FORMAT=JSON` 中的 `r_rows`（实际行）vs `rows`（预估行）、`r_filtered`、`r_loops`、`r_total_time_ms`、`r_buffer_size` 与 `pages_read_time_ms`。
- **入口**：[MySQL 专章](/products/mysql/syntax/explain#explain) · [MySQL 实测](/products/mysql/sample-data-ops) · [MariaDB 专章](/products/mariadb/syntax/explain#explain) · [MariaDB 实测](/products/mariadb/sample-data-ops)

### SQLite & DuckDB
- **SQLite**：关注是否出现全表 `SCAN table`、是否命中 `SEARCH table USING [COVERING] INDEX`，以及是否触发 `USE TEMP B-TREE FOR ORDER BY / GROUP BY`；CLI 可配 `.timer on` 与 `.eqp full`。
- **DuckDB**：关注向量化流水线各算子的 CPU 耗时占比、基数变化（Rows）、Parquet/列存 Zonemap 行组跳过率与 Hash Join 构建侧大小。
- **入口**：[SQLite 专章](/products/sqlite/syntax/explain#explain) · [SQLite 实测](/products/sqlite/sample-data-ops) · [DuckDB 专章](/products/duckdb/syntax/explain#explain) · [DuckDB 实测](/products/duckdb/sample-data-ops)

### SQL Server & Oracle
- **SQL Server**：重点看 **`logical reads`（逻辑读 8KB 页数，比毫秒耗时更稳定反映查询代价）**、`Index Seek` vs `Index/Table Scan`、Key Lookup 回表次数及预估偏差引发的 Memory Grant / TempDB Spill。会话测完务必关闭 `SET STATISTICS XML OFF` 与 `SET SHOWPLAN_XML OFF`。
- **Oracle**：重点看 `E-Rows` vs `A-Rows`、`Buffers`（一致性读）、`Reads`（物理读）、`+outline`（确认 `LEADING` 连接顺序）与 `+peeked_binds`（排查绑定变量窥探走偏）。查询 `DISPLAY_CURSOR` 需 `V$SQL` / `V$SQL_PLAN_STATISTICS_ALL` 权限。
- **入口**：[SQL Server 专章](/products/mssqlserver/syntax/explain#explain) · [SQL Server 实测](/products/mssqlserver/sample-data-ops) · [Oracle 专章](/products/oracle/syntax/explain#explain) · [Oracle 实测](/products/oracle/sample-data-ops)

### ClickHouse
- **关键指标**：主键与跳数索引剪枝前后的 `Parts` 与 **`Granules`（默认 8,192 行/颗粒）**；`system.query_log`（按 `normalized_query_hash` 聚合 P95/P99）中的 `SelectedMarks`、`ReadCompressedBytes`、`MemoryTracker` 峰值内存及 JOIN 基数 `q-error`。并行度另看 `EXPLAIN PIPELINE`。
- **入口**：[ClickHouse 专章](/products/clickhouse/syntax/explain#explain) · [ClickHouse 实测](/products/clickhouse/sample-data-ops)

### MongoDB
- **关键指标**：`COLLSCAN` vs `IXSCAN` / `EXPRESS_IXSCAN`；是否出现阻塞式内存 `SORT`；**`totalDocsExamined == 0` 且无 `FETCH` 阶段代表命中覆盖索引（`PROJECTION_COVERED`）**；MongoDB 8.3+ 新增 `peakTrackedMemBytes`。
- **入口**：[MongoDB 执行计划专章](/products/mongodb/syntax/explain#explain) · [MongoDB 容器实测计划](/products/mongodb/sample-data-ops)

### Elasticsearch & OpenSearch
- **关键指标**：各分片 `query` 的 `time_in_nanos` 与 `breakdown`（`create_weight` / `next_doc` / `advance`）、被剪枝分片的 `MatchNoDocsQuery`、kNN 向量 `rewrite_time`、`collector` 与 `aggregations` 耗时拆分；查看底层 Lucene 改写可用 `_validate/query?rewrite=true`。
- **避坑**：**Profile 采集开销极大，且不含协调节点归并、Fetch `_source` 与网络传输耗时**；压测对标前调用 `POST /<idx>/_cache/clear` 排除缓存干扰。
- **入口**：[Elasticsearch 专章](/products/elasticsearch/syntax/explain#explain) · [ES 实测](/products/elasticsearch/sample-data-ops) · [OpenSearch 专章](/products/opensearch/syntax/explain#explain) · [OpenSearch 实测](/products/opensearch/sample-data-ops)

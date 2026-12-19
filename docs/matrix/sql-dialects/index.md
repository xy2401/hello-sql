# SQL 方言与跨库常用查询对比

不同数据库即便提供相似的 SQL 子集或声明式 API，在**空值排序、大小写规则、连续分桶补零、横向连接与递归防环、数组同元素匹配、并发 Upsert 边界以及执行计划指标**上仍有显著差异。

本目录按 8 个专题组织跨库查询。可从代码示例进入产品语法章节，已采集的案例另附环境与执行记录。

## 8 大查询专题

<div class="path-grid">
  <article class="path-card"><a href="./pagination"><h3>1. 筛选、空值与游标分页</h3><p>三值逻辑、NULL 排序落点、空串与缺失语义、大小写规则，以及 Keyset / search_after 深分页。</p></a></article>
  <article class="path-card"><a href="./aggregation"><h3>2. 聚合分组、去重与区间分桶</h3><p>单趟条件聚合、HyperLogLog 近似去重、数值与时间分桶，以及空桶补零与线性插值。</p></a></article>
  <article class="path-card"><a href="./joins-cte"><h3>3. 关联查询、横向连接与递归 CTE</h3><p>FULL JOIN、LATERAL / APPLY / ASOF JOIN、CTE 物化与防环，以及文档/搜索引擎关联边界。</p></a></article>
  <article class="path-card"><a href="./window-topn"><h3>4. 窗口函数、帧陷阱与分组 Top-N</h3><p>QUALIFY、LIMIT n BY、DISTINCT ON SkipScan、默认帧陷阱与 IGNORE NULLS 前向填充。</p></a></article>
  <article class="path-card"><a href="./json-arrays"><h3>5. JSON 与数组同元素匹配</h3><p>JSONB / 列式 JSON 提取、保留空数组展开，以及对象数组同元素多条件匹配与索引加速。</p></a></article>
  <article class="path-card"><a href="./upsert"><h3>6. 幂等写入（UPSERT）与返回行</h3><p>ON CONFLICT、ON DUPLICATE KEY、MERGE 并发锁、ReplacingMergeTree、RETURNING OLD/NEW 与局部更新。</p></a></article>
  <article class="path-card"><a href="./text-search"><h3>7. 模糊匹配、正则与全文检索</h3><p>前缀/子串索引命中条件、CJK 中文分词红线、FTS5、ClickHouse 倒排索引与 ES BM25。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>8. 执行计划黄金命令与调优红线</h3><p>静态预估计划 vs 真实执行剖析、关键扫描与内存诊断指标，以及各引擎实测避坑要点。</p></a></article>
</div>

---

## 按任务选择产品手册

- 报表、分桶和分布式事务可先看 [分析与分布式 SQL](/matrix/architecture)。
- 过滤条件改变近邻结果的例子见 [向量检索与过滤](/matrix/vector)。
- [数据库目录](/products/) 可以检索嵌入式数据库、宽列、时序和其他类型的手册。

## 有采集记录的 22 款产品

下列版本对应 [查询案例库](/reference/examples/) 的采集环境。未采集的示例在对应页面中单独标明。

### 通用关系型
- **PostgreSQL 18**：[常用查询语法](/products/postgresql/syntax/) · [示例数据操作](/products/postgresql/sample-data-ops)（`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`）
- **MySQL 8.4 LTS**：[常用查询语法](/products/mysql/syntax/) · [示例数据操作](/products/mysql/sample-data-ops)（`EXPLAIN ANALYZE`）
- **MariaDB 11.8 LTS**：[常用查询语法](/products/mariadb/syntax/) · [示例数据操作](/products/mariadb/sample-data-ops)（`ANALYZE FORMAT=JSON`）
- **SQL Server 2022**　[常用查询语法](/products/mssqlserver/syntax/) · [示例数据操作](/products/mssqlserver/sample-data-ops)（`SET STATISTICS IO, TIME, XML ON`）
- **Oracle AI Database 26ai**：[常用查询语法](/products/oracle/syntax/) · [示例数据操作](/products/oracle/sample-data-ops)（`DBMS_XPLAN.DISPLAY_CURSOR`）

### 分布式 SQL
- **TiDB 8.5 LTS**：[常用查询语法](/products/tidb/syntax/) · [示例数据操作](/products/tidb/sample-data-ops)（MySQL 协议 · `EXPLAIN ANALYZE` `cop[tikv]`）
- **CockroachDB 25.2**：[常用查询语法](/products/cockroachdb/syntax/) · [示例数据操作](/products/cockroachdb/sample-data-ops)（PG 协议 · KV Spans 剖析）

### 嵌入式关系型
- **SQLite 3**：[常用查询语法](/products/sqlite/syntax/) · [示例数据操作](/products/sqlite/sample-data-ops)（`EXPLAIN QUERY PLAN`）

### 分析型数据库
- **DuckDB 2.0**：[常用查询语法](/products/duckdb/syntax/) · [示例数据操作](/products/duckdb/sample-data-ops)（向量化 `EXPLAIN ANALYZE`）
- **ClickHouse 25.8**：[常用查询语法](/products/clickhouse/syntax/) · [示例数据操作](/products/clickhouse/sample-data-ops)（`EXPLAIN PLAN indexes = 1` + `system.query_log`）

### 时序数据库
- **TimescaleDB 2.21**：[常用查询语法](/products/timescaledb/syntax/) · [示例数据操作](/products/timescaledb/sample-data-ops)（PG 扩展 · Chunk 裁剪）
- **InfluxDB 2.7**：[常用查询语法](/products/influxdb/syntax/) · [示例数据操作](/products/influxdb/sample-data-ops)（Flux · `import "profiler"`）

### 文档数据库
- **MongoDB 8.0**：[语法总览](/products/mongodb/syntax/) · [示例数据操作](/products/mongodb/sample-data-ops)（MQL / 聚合管道 · `explain('executionStats')`）
- **Apache CouchDB 3.5**：[常用查询语法](/products/couchdb/syntax/) · [示例数据操作](/products/couchdb/sample-data-ops)（Mango JSON · `/_explain`）

### 全文搜索引擎
- **Elasticsearch 9.1**：[常用查询语法](/products/elasticsearch/syntax/) · [示例数据操作](/products/elasticsearch/sample-data-ops)（Query DSL · `"profile": true`）
- **OpenSearch 3.2**：[常用查询语法](/products/opensearch/syntax/) · [示例数据操作](/products/opensearch/sample-data-ops)（Query DSL · `"profile": true`）

### 图数据库
- **Neo4j 2025.08**：[常用查询语法](/products/neo4j/syntax/) · [示例数据操作](/products/neo4j/sample-data-ops)（Cypher 5 · `PROFILE` DB Hits）

### 键值存储
- **Redis 8.2**：[常用查询语法](/products/redis/syntax/) · [示例数据操作](/products/redis/sample-data-ops)（`SLOWLOG` + `OBJECT ENCODING`）
- **Valkey 9.0**：[常用查询语法](/products/valkey/syntax/) · [示例数据操作](/products/valkey/sample-data-ops)（`COMMANDLOG SLOW` + `MEMORY USAGE`）

### 宽列数据库
- **Apache Cassandra 5.0**：[常用查询语法](/products/cassandra/syntax/) · [示例数据操作](/products/cassandra/sample-data-ops)（CQL / SAI · `TRACING ON`）
- **ScyllaDB 2025.2**：[常用查询语法](/products/scylladb/syntax/) · [示例数据操作](/products/scylladb/sample-data-ops)（CQL · Shard 级 `TRACING ON`）

### 浏览器存储
- **IndexedDB**　[索引与事务操作](/products/indexeddb/syntax/) · [示例数据操作](/products/indexeddb/sample-data-ops)（无头 Chrome 实测）

# SQL 方言与跨库常用查询对比

不同数据库即便提供相似的 SQL 子集或声明式 API，在**空值排序、大小写规则、连续分桶补零、横向连接与递归防环、数组同元素匹配、并发 Upsert 边界以及执行计划指标**上仍有显著差异。

本目录将跨库常用查询按 8 个独立专题拆解，采用**按实现流派对比 + 多引擎代码标签页**的方式呈现，每个专题都可直接跳转至对应数据库的语法专章与容器实测工作台。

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

## 全部 22 款数据库专章与实测工作台

本站全部 22 款数据库（含浏览器本地 IndexedDB / OPFS）均提供独立的常用查询手册与真实环境采集的示例数据工作台：

### 单机与企业关系型
- **PostgreSQL 18**：[常用查询语法](/products/postgresql/syntax/) · [示例数据操作](/products/postgresql/sample-data-ops)（`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`）
- **MySQL 8.4 LTS**：[常用查询语法](/products/mysql/syntax/) · [示例数据操作](/products/mysql/sample-data-ops)（`EXPLAIN ANALYZE`）
- **MariaDB 11.8 LTS**：[常用查询语法](/products/mariadb/syntax/) · [示例数据操作](/products/mariadb/sample-data-ops)（`ANALYZE FORMAT=JSON`）
- **SQL Server 2022 / 2025**：[常用查询语法](/products/mssqlserver/syntax/) · [示例数据操作](/products/mssqlserver/sample-data-ops)（`SET STATISTICS IO, TIME, XML ON`）
- **Oracle AI Database 26ai**：[常用查询语法](/products/oracle/syntax/) · [示例数据操作](/products/oracle/sample-data-ops)（`DBMS_XPLAN.DISPLAY_CURSOR`）

### 分布式 NewSQL
- **TiDB 8.5 LTS**：[常用查询语法](/products/tidb/syntax/) · [示例数据操作](/products/tidb/sample-data-ops)（MySQL 协议 · `EXPLAIN ANALYZE` `cop[tikv]`）
- **CockroachDB 25.2**：[常用查询语法](/products/cockroachdb/syntax/) · [示例数据操作](/products/cockroachdb/sample-data-ops)（PG 协议 · KV Spans 剖析）

### 嵌入式、分析 OLAP 与时序
- **SQLite 3**：[常用查询语法](/products/sqlite/syntax/) · [示例数据操作](/products/sqlite/sample-data-ops)（`EXPLAIN QUERY PLAN`）
- **DuckDB 2.0**：[常用查询语法](/products/duckdb/syntax/) · [示例数据操作](/products/duckdb/sample-data-ops)（向量化 `EXPLAIN ANALYZE`）
- **ClickHouse 25.8**：[常用查询语法](/products/clickhouse/syntax/) · [示例数据操作](/products/clickhouse/sample-data-ops)（`EXPLAIN PLAN indexes = 1` + `system.query_log`）
- **TimescaleDB 2.21**：[常用查询语法](/products/timescaledb/syntax/) · [示例数据操作](/products/timescaledb/sample-data-ops)（PG 扩展 · Chunk 裁剪）
- **InfluxDB 2.7**：[常用查询语法](/products/influxdb/syntax/) · [示例数据操作](/products/influxdb/sample-data-ops)（Flux · `import "profiler"`）

### 文档、搜索与图数据库
- **MongoDB 8.0**：[语法总览](/products/mongodb/syntax/) · [示例数据操作](/products/mongodb/sample-data-ops)（MQL / 聚合管道 · `explain('executionStats')`）
- **Apache CouchDB 3.5**：[常用查询语法](/products/couchdb/syntax/) · [示例数据操作](/products/couchdb/sample-data-ops)（Mango JSON · `/_explain`）
- **Elasticsearch 9.1**：[常用查询语法](/products/elasticsearch/syntax/) · [示例数据操作](/products/elasticsearch/sample-data-ops)（Query DSL · `"profile": true`）
- **OpenSearch 3.2**：[常用查询语法](/products/opensearch/syntax/) · [示例数据操作](/products/opensearch/sample-data-ops)（Query DSL · `"profile": true`）
- **Neo4j 2025.08**：[常用查询语法](/products/neo4j/syntax/) · [示例数据操作](/products/neo4j/sample-data-ops)（Cypher 5 · `PROFILE` DB Hits）

### 内存键值、宽列与浏览器本地存储
- **Redis 8.2**：[常用查询语法](/products/redis/syntax/) · [示例数据操作](/products/redis/sample-data-ops)（`SLOWLOG` + `OBJECT ENCODING`）
- **Valkey 9.0**：[常用查询语法](/products/valkey/syntax/) · [示例数据操作](/products/valkey/sample-data-ops)（`COMMANDLOG SLOW` + `MEMORY USAGE`）
- **Apache Cassandra 5.0**：[常用查询语法](/products/cassandra/syntax/) · [示例数据操作](/products/cassandra/sample-data-ops)（CQL / SAI · `TRACING ON`）
- **ScyllaDB 2025.2**：[常用查询语法](/products/scylladb/syntax/) · [示例数据操作](/products/scylladb/sample-data-ops)（CQL · Shard 级 `TRACING ON`）
- **Browser Database（IndexedDB 3.0 & OPFS）**：[常用查询语法](/products/browser/syntax/) · [示例数据操作](/products/browser/sample-data-ops)（无头 Chrome 实测）

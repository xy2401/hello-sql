# CockroachDB 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 **CockroachDB 25.2**（兼容 PostgreSQL 协议、默认提供 **`SERIALIZABLE`** 强一致隔离级别，底层基于 Raft + Pebble KV）在分布式键设计、游标分页、`AS OF SYSTEM TIME` 免锁读、`JSONB` 倒排索引、原生 `UPSERT` 与 KV Span 剖析中的工程准则。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测结果与执行计划**：[CockroachDB 示例数据操作](../sample-data-ops)
- **单机 PostgreSQL 语法对照**：[PostgreSQL 常用查询与调优语法](/products/postgresql/syntax/)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>与 PG 相反的 NULL 默认排序、行值游标剪枝 KV Span、AS OF SYSTEM TIME 免锁读、JSONB 倒排索引与 trigram。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>UUID 与 Hash-Sharded 防热点、原生单批次 UPSERT vs ON CONFLICT、40001 事务重试铁律与分批删除。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>FILTER 条件聚合、步长规整与 generate_series 补零、STORING 覆盖索引消回表 RPC、LATERAL 与窗口 Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN (OPT, VERBOSE) 与 EXPLAIN ANALYZE、spans 剪枝、KV time/batches 与非预期 index join 排查。</p></a></article>
</div>

---

## 按任务快速定位

- **与 PG 分叉的 `NULL` 排序、行值游标与 Follower Read**：[空值排序、KV Span 游标与 `AS OF SYSTEM TIME`](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **`JSONB` 展开与 `CREATE INVERTED INDEX` 倒排索引**：[`JSONB` 倒排索引与 `@>` 过滤](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **模糊匹配与 trigram 倒排索引**：[`ILIKE` 与 trigram 倒排索引](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **`UUID` / 哈希分片防热点、局部更新与分批删除**：[防热点主键、原子更新与分批清理](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **原生 `UPSERT` vs `ON CONFLICT` 与 `40001` 重试铁律**：[单批次 `UPSERT` 与 `SERIALIZABLE` 重试](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **条件聚合、步长规整分桶与 `generate_series` 补零**：[`FILTER`、时间步长取整与空桶补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`STORING` 覆盖索引消回表 RPC、`LATERAL` 与 `DISTINCT ON`**：[`STORING` 索引、`LATERAL` 与递归 CTE](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **窗口函数与分组 Top-N**：[`ROW_NUMBER()` 与分组排名](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **KV `spans`、`KV time` / `batches` 与 `index join` 剖析**：[`EXPLAIN ANALYZE` 分布式 KV 诊断](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

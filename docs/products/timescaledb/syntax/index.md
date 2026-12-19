# TimescaleDB 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，聚焦构建在 PostgreSQL 之上的时序扩展 TimescaleDB 在超表（Hypertable）Chunk 裁剪、`time_bucket_gapfill` 插值、可卷起 HyperLogLog、列式压缩写入与 **SkipScan** 最新状态加速等核心能力。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测超表计划与耗时**：[TimescaleDB 示例数据操作](../sample-data-ops)
- **PostgreSQL 通用 SQL 基线**：[PostgreSQL 常用查询与调优语法](/products/postgresql/syntax/)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>左闭右开时间窗 Chunk 裁剪、继承 PG 空值与行值游标、JSONB GIN 与 pg_trgm/tsvector 全文检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>按时间有序批量写入、列式压缩 Chunk 更新边界、包含时间键的 ON CONFLICT 幂等与 drop_chunks 淘汰。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>time_bucket_gapfill 与 locf/interpolate、可卷起 Toolkit HLL、DISTINCT ON + SkipScan（≥26× 加速）。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN (ANALYZE, BUFFERS)、ChunkAppend 裁剪核验、Custom Scan (SkipScan) 与 DecompressChunk 下推。</p></a></article>
</div>

---

## 按任务快速定位

- **左闭右开时间窗、Chunk 裁剪与游标分页**：[超表时间窗与行值游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **设备标签 JSONB 检索与 GIN 索引**：[继承 PG JSONB 与 `@?` 过滤](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **日志模糊匹配与全文检索**：[继承 PG `pg_trgm` 与 `tsvector`](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量上报、压缩分块更新与 `drop_chunks` 淘汰**：[批量写入、压缩 Chunk 修改与安全清理](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **时序补采与重放幂等去重（必含时间键）**：[超表 `ON CONFLICT (device_id, ts)` 幂等写入](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **原生空桶补零、插值与可卷起 HLL 去重**：[`time_bucket_gapfill`、`locf()`、`interpolate()` 与 HLL](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **每台设备最新状态极速查询（≥26× 加速）**：[`DISTINCT ON` 与 `SkipScan` 算子](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **窗口函数、前向填充与时序分组 Top-N**：[窗口帧与 `locf()` / `ROW_NUMBER()`](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **Chunk 裁剪、`SkipScan` 与压缩分块计划核验**：[`EXPLAIN (ANALYZE, BUFFERS)` 三大核验项](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

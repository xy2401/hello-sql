# PostgreSQL 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 PostgreSQL（重点覆盖 **PG 14 ～ PG 19** 演进边界）的高频实用写法、边界陷阱与优化器配合要点，便于持续按场景积累。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测计划与耗时**：[PostgreSQL 示例数据操作](../sample-data-ops)
- **浏览器实验**　[PGlite / PostgreSQL WASM 工作台](/playground/pglite)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>NULL 排序与安全相等、行值游标分页、JSONB @? 与 GIN 索引、pg_trgm 与全文检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>批量 INSERT RETURNING、JSONB 局部更新、ON CONFLICT 防死锁、PG 18 RETURNING OLD/NEW 与分批删除。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>FILTER 条件聚合、date_bin/width_bucket 分桶与补零、LATERAL、DISTINCT ON、CYCLE 递归防环与 IGNORE NULLS。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN (ANALYZE, BUFFERS)、GENERIC_PLAN、核心扫描/内存诊断信号与写操作回滚红线。</p></a></article>
</div>

---

## 按任务快速定位

- **筛选、空值排序与深翻页**：[空值语义与行值游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **展开 JSONB 数组与单元素多条件匹配**：[JSONB 提取与 `@?` GIN 索引](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **前缀、子串 `%abc%` 与中文全文检索**：[`text_pattern_ops`、`pg_trgm` 与 `tsvector`](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增、局部更新与分批删除**：[新增、局部更新与安全删除](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **高并发幂等 Upsert 与返回变更前后行**：[`ON CONFLICT` 与 `RETURNING OLD/NEW`](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **单趟条件计数、时间/数值分桶与空桶补零**：[`FILTER`、`date_bin`、`width_bucket` 与补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **横向子查询、分组 Top-1 与防环递归树**：[`LATERAL`、`DISTINCT ON` 与 `CYCLE` CTE](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **窗口帧陷阱、排名与前向填充（LOCF）**：[窗口帧与 `IGNORE NULLS`](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **慢查询剖析、统计信息与 `work_mem` 落盘排查**：[执行计划黄金命令与诊断信号](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

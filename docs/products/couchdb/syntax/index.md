# Apache CouchDB 常用查询与调优语法（Mango & MapReduce）

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，整理 **Apache CouchDB（实测 3.5）** 在 Mango 声明式查询（`/_find`）、MapReduce 增量预聚合视图（`/_design/.../_view`）、MVCC `_rev` 乐观锁写入与 `/_explain` 索引诊断中的核心工程规范。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测结果与执行计划**：[CouchDB 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（Mango · R）</h3><p>null 与 $exists 区分、sort 强索引耦合铁律、bookmark 游标深分页、$elemMatch 数组匹配与 Nouveau 全文检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新、乐观锁与删除（CUD）</h3><p>PUT/POST 写入与 _bulk_docs 批处理、整文档替换、MVCC _rev 乐观锁（409 Conflict）与 _deleted 墓碑机制。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. MapReduce 视图、关联与分组 Top-N</h3><p>Design View 增量 _stats 预聚合、group_level 多维上卷、Linked Documents 单趟关联与复合键分组 Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与索引核验</h3><p>POST /_explain 静态预检、防回退 _all_docs 守则、use_index 锁定与 execution_stats 扫描产出比监控。</p></a></article>
</div>

---

## 按任务快速定位

- **`null` 与缺失区分、`sort` 索引对齐与 `bookmark` 深分页**：[选择器、排序约束与游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **标量数组包含与对象数组 `$elemMatch` 同元素匹配**：[数组与半结构化查询](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **`$regex` 扫描避坑与 Clouseau / Nouveau 全文检索**：[正则与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量 `_bulk_docs` 写入、`_rev` 乐观锁更新与墓碑删除**：[新增与批写](./writes#insert) · [整文档更新](./writes#update) · [MVCC `_rev` 乐观锁](./writes#upsert) · [删除与墓碑](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **MapReduce 增量预聚合与 `group_level` 多维上卷**：[MapReduce 预聚合视图](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **复合主键聚簇与 View Linked Documents 单趟关联**：[文档关系与 Linked Documents](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **复合视图键 `descending=true` 区间取分组 Top-N**：[分组区间 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`/_explain` 静态预检与 `execution_stats` 实测诊断**：[执行计划与索引核验](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测计划见 [示例数据操作](../sample-data-ops)

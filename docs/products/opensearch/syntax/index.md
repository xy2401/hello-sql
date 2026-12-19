# OpenSearch 常用查询与调优 DSL

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，整理 **OpenSearch（2.x / 3.x，实测 3.2）** 在 JSON Query DSL、聚合框架、SQL / **PPL（Piped Processing Language）** 管道分析及分片级剖析中的高频写法与工程规范（与 Elasticsearch 差异对照见 [Elasticsearch 常用查询与调优 DSL](/products/elasticsearch/syntax/)）。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测结果与剖析**：[OpenSearch 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（Query DSL · R）</h3><p>空值映射规则、/_search/point_in_time 游标深分页、nested 与 flat_object（对比 ES flattened）及 wildcard 检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新、Upsert 与删除（CUD）</h3><p>_doc/_create 与 _bulk 批写、_update 局部更新、doc_as_upsert 与 if_seq_no 乐观锁（409 冲突）及 ISM 清理。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、PPL 管道与分组 Top-N</h3><p>filter/filters 条件桶、cardinality (HLL++)、date_histogram 补零、反范式/PPL 管道分析与 top_hits/collapse。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与分片剖析</h3><p>_validate/query 改写预检、"profile": true 算子级耗时、collect/post_collection 指标与缓存清理红线。</p></a></article>
</div>

---

## 按任务快速定位

- **空值索引规则、大小写与 `/_search/point_in_time` 深分页**：[空值、大小写与深分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **对象数组 `nested` 与动态键值 `flat_object`**：[半结构化对象与动态字段](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **前导通配 `wildcard`、BM25 打分与 `bool.filter` 缓存**：[通配符与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **单条/批量写入、局部更新、乐观锁 Upsert 与删除**：[新增与批写](./writes#insert) · [局部更新](./writes#update) · [乐观锁 Upsert](./writes#upsert) · [删除与 ISM 清理](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **条件桶、`cardinality` (HLL++) 与 `date_histogram` 补零**：[条件桶、去重与时间分桶](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **反范式建模、父子 `join` 边界与 PPL 管道分析**：[关联边界与 PPL 管道](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`top_hits` 桶内排行与 `collapse` 顶层折叠**：[分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`_validate/query` 预检与 `"profile": true` 剖析**：[执行计划剖析](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测计划见 [示例数据操作](../sample-data-ops)

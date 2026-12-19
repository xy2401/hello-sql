# Elasticsearch 常用查询与调优 DSL

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，整理 **Elasticsearch（8.x / 9.x）** 基于 Apache Lucene 倒排索引与列存（DocValues）的高频 Query DSL 写法、边界陷阱与分片调优规范（与 OpenSearch 差异对照见 [OpenSearch 常用查询与调优 DSL](/products/opensearch/syntax/)）。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测 JSON DSL 与 `profile` 耗时**：[Elasticsearch 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（Query DSL · R）</h3><p>空值不入索引规则、text vs keyword 大小写、PIT + search_after 深分页、nested/flattened 与 wildcard 全文检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新、Upsert 与删除（CUD）</h3><p>_doc/_create 与 _bulk 批写、_update 局部更新、乐观锁 if_seq_no 幂等 Upsert、静默忽略陷阱与 ILM 清理。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、关联边界与分组 Top-N</h3><p>filter/filters 条件桶、cardinality (HLL++) 内存预算、date_histogram 空桶补零、父子 join 限制与 collapse/top_hits。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与分片剖析</h3><p>_validate/query 改写预检、"profile": true 分片级 breakdown 诊断、Fetch 盲区与缓存清理守则。</p></a></article>
</div>

---

## 按任务快速定位

- **空值不入索引、大小写语义与 `PIT + search_after` 深分页**：[空值、大小写与深分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **对象数组 `nested` 防错配与动态属性 `flattened`**：[半结构化对象数组与动态字段](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **前导通配 `wildcard`、BM25 全文检索与 `bool.filter` 缓存**：[通配符与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **单条/批量写入、局部更新、乐观锁 Upsert 与安全删除**：[新增与批写](./writes#insert) · [局部更新](./writes#update) · [乐观锁 Upsert](./writes#upsert) · [删除与生命周期](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **条件桶、`cardinality` (HLL++) 去重与 `date_histogram` 补零**：[条件桶、去重与时间直方图](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **宽表反范式与父子 `join` 路由限制**：[关联红线与父子文档](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`collapse` 字段折叠与 `top_hits` 分组 Top-N**：[分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`_validate/query` 改写预检与 `"profile": true` 分片剖析**：[执行计划剖析](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测计划见 [示例数据操作](../sample-data-ops)

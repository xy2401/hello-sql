# Apache Cassandra 5.0 (CQL) 常用查询与调优语法

Apache Cassandra 是基于无主环形拓扑（Masterless Ring）与 LSM-Tree（SSTable）存储引擎的分布式宽列数据库。在 CQL（Cassandra Query Language）中，**表结构必须围绕查询路径（Query-Driven Modeling）反向设计**。本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题汇总 Cassandra 5.0 核心语法与调优红线。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) · C++ 实现对照：[ScyllaDB 常用查询语法](/products/scylladb/syntax/)
- **容器实测结果与追踪时间线**：[Cassandra 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询与 SAI 索引（CQL · R）</h3><p>分区键/聚簇列铁律、单分区元组游标翻页、ALLOW FILTERING 红线、集合查询与 5.0 全新 SAI 索引。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 盲写 Upsert、LWT 与墓碑治理（CUD）</h3><p>省略 NULL / UNSET 防墓碑、非冻结集合增量更新、Paxos/Accord LWT 轻量事务、TTL 与整分区清理。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 时间桶聚合、静态列与分区 Top-N</h3><p>单分区聚合边界、Time-Bucketing 防宽分区、COUNTER 计数表、STATIC 列反范式与天然聚簇 Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 全链路追踪 TRACING ON</h3><p>剖析副本扇出、SSTable 合并读取、tombstone cells 墓碑告警与布隆过滤器/键缓存命中状态。</p></a></article>
</div>

---

## 按任务快速定位

- **分区键/聚簇列分工、`ALLOW FILTERING` 红线与单分区元组游标深分页**：[主键铁律与单分区游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **集合 `CONTAINS`/`CONTAINS KEY` 与 `SELECT JSON` 读取**：[集合与 JSON 查询](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **Cassandra 5.0 SAI（Storage-Attached Indexing）文本分析与向量 ANN 检索**：[5.0 SAI 索引与文本/向量检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **省略 `NULL`/`UNSET` 防墓碑、默认盲写 Upsert、LWT `IF NOT EXISTS` 与 `TTL` 清理**：[写入防墓碑](./writes#insert) · [局部更新与 Counter](./writes#update) · [盲写 Upsert 与 LWT](./writes#upsert) · [删除、TTL 与墓碑](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **单分区聚合、时间桶（Time-Bucketing）防宽分区与 `COUNTER` 表**：[单分区聚合、时间桶与计数器](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **无 `JOIN` 下的 `STATIC` 静态列与查询驱动多表反范式**：[静态列与查询驱动反范式](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`CLUSTERING ORDER BY` 天然每分区 Top-N**：[天然每分区 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`TRACING ON` 核验副本扇出、SSTable 读取与墓碑数量**：[分布式追踪 TRACING ON](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测案例：[示例数据操作](../sample-data-ops)

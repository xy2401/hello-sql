# ScyllaDB (CQL) 常用查询与调优语法

ScyllaDB 2025.2 是基于 C++ Seastar 共享无锁（Shared-Nothing）异步架构重写的高吞吐、低尾延迟宽列数据库，完整兼容 Apache Cassandra（CQL）与 Amazon DynamoDB 生态。由于在节点内部进一步按 **CPU 核心（Shard-per-Core）** 切分数据与内存，ScyllaDB 在分区均衡、局部二级索引、**`BYPASS CACHE`** 及 **`PER PARTITION LIMIT`** 等语法上拥有鲜明的工程特性。本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题整理核心模式。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) · Cassandra 对照：[Cassandra 5.0 常用查询语法](/products/cassandra/syntax/)
- **容器实测结果与分片级追踪**：[ScyllaDB 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询与 Shard 路由（CQL · R）</h3><p>Shard-per-Core 热点防护、单分区元组游标分页、FROZEN/非冻结集合与全局/局部二级索引。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 写入、LWT 与墓碑/TTL 治理（CUD）</h3><p>防 NULL 墓碑写入、非冻结集合增量更新、LWT Paxos 条件写与避免同秒 TTL 集中过期墓碑带。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 前缀聚合、BYPASS CACHE 与 Top-N</h3><p>单分区前缀 GROUP BY、BYPASS CACHE 保护在线 Row Cache、物化视图/局部索引与 PER PARTITION LIMIT。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 分片级追踪 TRACING ON</h3><p>观察 [shard X] CPU 核心路由、Row cache hit vs Querying SSTable 与 ALLOW FILTERING 读放大诊断。</p></a></article>
</div>

---

## 按任务快速定位

- **Shard-per-Core 热点防护、防墓碑与单分区元组游标深分页**：[Shard 热点防护与游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **`FROZEN`/非冻结集合与 `SELECT JSON` 读取**：[集合与 JSON 读取](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **基于物化视图的全局二级索引与同 Shard 局部二级索引**：[全局/局部二级索引与检索边界](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **防 `NULL` 墓碑写入、非冻结集合更新、LWT `IF NOT EXISTS` 与 `TTL` 治理**：[写入与分桶打散](./writes#insert) · [集合增量更新](./writes#update) · [LWW 与 LWT 轻量事务](./writes#upsert) · [删除与 TTL 墓碑带](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **单分区前缀 `GROUP BY` 与 `BYPASS CACHE` 离线扫描保护**：[前缀聚合与 BYPASS CACHE](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **无 `JOIN` 下的物化视图、局部索引与静态列建模**：[物化视图、局部索引与静态列](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`PER PARTITION LIMIT N` 批量分组 Top-N**：[PER PARTITION LIMIT 分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`TRACING ON` 核验 `[shard X]` 路由与 Row Cache 命中**：[Shard 级追踪 TRACING ON](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测案例：[示例数据操作](../sample-data-ops)

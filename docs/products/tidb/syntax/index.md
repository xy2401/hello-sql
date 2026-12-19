# TiDB 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，聚焦 **TiDB 8.5 LTS**（兼容 MySQL 8.0 协议与语法，底层基于 TiKV + TiFlash）在分布式热点规避、游标深分页、Coprocessor 下推、多值 JSON 索引、`BATCH DELETE` 与跨节点 `EXPLAIN ANALYZE` 诊断中的工程准则。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测结果与执行计划**：[TiDB 示例数据操作](../sample-data-ops)
- **单机 MySQL 语法对照**：[MySQL 8.4 常用查询与调优语法](/products/mysql/syntax/)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>NULL 排序与 &lt;=&gt;、行值游标防 RPC 放大、AS OF TIMESTAMP 快照读、JSON 多值索引与模糊匹配。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>AUTO_RANDOM 防写热点、分批控制事务大小、ON DUPLICATE KEY UPDATE 与原生 BATCH DELETE。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>Coprocessor 下推聚合、TiFlash MPP 去重、RECURSIVE 补零、HashJoin/IndexJoin Hint 与窗口 Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN ANALYZE 四把钥匙：estRows/actRows、root vs cop[tikv]/cop[tiflash]、MVCC 跳过键与落盘。</p></a></article>
</div>

---

## 按任务快速定位

- **空值排序、行值游标深分页与历史快照读**：[空值语义、游标分页与 `AS OF TIMESTAMP`](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **JSON 提取与 TiDB 6.6+ 多值索引**：[`->>`、`MEMBER OF` 与多值索引](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **排序规则与模糊前缀检索**：[New Collation、`LIKE` 与索引前缀](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **`AUTO_RANDOM` 防热点、分批写入与 `BATCH DELETE`**：[分布式主键、分批事务与原生 `BATCH DELETE`](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **悲观事务幂等 Upsert（与 MySQL 8.4 分叉点）**：[`ON DUPLICATE KEY UPDATE VALUES(col)`](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **Coprocessor 下推条件聚合与时间分桶补零**：[`CASE WHEN` 下推、TiFlash MPP 与递归补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **分布式 Join 算子 Hint 与递归 CTE 防环**：[`HashJoin` / `IndexJoin` 与 `WITH RECURSIVE`](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **窗口函数与分组 Top-N**：[`ROW_NUMBER()` 派生表与窗口帧](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **跨节点执行计划剖析与 MVCC 版本扫描诊断**：[`EXPLAIN ANALYZE` 四把钥匙](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

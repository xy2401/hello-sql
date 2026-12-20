# ⚖️ 对比矩阵

从业务问题出发，用 [数据库选型助手](/reference/selection/) 确定候选产品，再用 [三种引擎实测](./compare) 比较同一查询在本地的结果。也可以在 [查询案例库](/reference/examples/) 查看手册示例、采集结果和执行计划。

要对比向量检索，可以先[按版本和接口筛选数据库](./vector-support)，再看[距离、索引与混合检索](./vector-queries)，最后用[四部电影的实测排名](./vector-benchmark)核对过滤和召回率。

<div class="path-grid">
  <article class="path-card"><a href="./architecture"><h3>分析与分布式 SQL</h3><p>比较 Doris、StarRocks 的明细与更新模型，以及 OceanBase、YugabyteDB 的事务边界。</p></a></article>
  <article class="path-card"><a href="./vector"><h3>向量检索与过滤</h3><p>调整查询方向和类别限制，核对 Milvus 与 Qdrant 示例中的余弦分数。</p></a></article>
  <article class="path-card"><a href="./connection-strings"><h3>连接串与驱动</h3><p>URI、JDBC、端口、TLS、命名空间与云端身份认证。</p></a></article>
  <article class="path-card"><a href="./sql-dialects/"><h3>SQL 方言与查询能力</h3><p>筛选分页、聚合与分桶、JOIN/CTE、窗口函数、JSON/数组、UPSERT、全文检索与执行计划。</p></a></article>
  <article class="path-card"><a href="./transactions"><h3>事务与一致性</h3><p>MVCC、隔离级别、分布式事务和失败语义。</p></a></article>
  <article class="path-card"><a href="./indexes-json"><h3>索引、搜索与 JSON</h3><p>B-tree、倒排、列存、向量与半结构化数据。</p></a></article>
  <article class="path-card"><a href="./scaling"><h3>扩展、复制与分片</h3><p>单机、读副本、Raft、分区键和云弹性。</p></a></article>
  <article class="path-card"><a href="./browser-wasm"><h3>浏览器与 WASM</h3><p>Worker、OPFS、IndexedDB、导入格式和限制。</p></a></article>
</div>

## 第一轮选型问题

1. 系统事实源还是派生索引？
2. 事务边界是单记录、单分区还是跨实体？
3. 主要访问模式是点查、关系组合、搜索、图遍历还是大扫描？
4. 是否需要多区域写入？可以接受什么一致性和延迟？
5. 团队能否承担目标产品的部署与故障恢复？

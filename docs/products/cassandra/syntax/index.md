# Apache Cassandra 5.0 (CQL) 常用查询与调优语法

Apache Cassandra 是基于无主环形拓扑（Masterless Ring）与 LSM-Tree（SSTable）存储引擎的分布式宽列数据库。在 CQL（Cassandra Query Language）中，**表结构必须围绕查询路径（Query-Driven Modeling）反向设计**。本页汇总 Cassandra 5.0 在分区键/聚簇列建模、单分区游标翻页、墓碑（Tombstone）规避、**5.0 全新 SAI（Storage-Attached Indexing）索引**、LWT 轻量事务幂等写及 `TRACING ON` 全链路追踪中的核心准则（与 C++ 实现的 ScyllaDB 对照见 [ScyllaDB 常用查询语法](/products/scylladb/syntax/)，容器实测结果与追踪时间线见 [示例数据操作](../sample-data-ops)）。

## 1. 空值与墓碑（Tombstone）红线、主键铁律与单分区游标分页 {#pagination}

- **写 `NULL` 即产生墓碑（头号稳定性杀手！）**：在 LSM-Tree 追加写架构中，向某列显式插入或更新 `null`（包括 ORM 框架把未赋值字段一并绑定为 `null`！）会写入一条 **Tombstone（删除标记）**。单次查询一旦扫过过多墓碑（默认超过 `tombstone_failure_threshold = 100000`），协调节点会直接报错中止查询！**守则**：缺省字段在 `INSERT` 语句中直接省略列名，或使用 Prepared Statement 的 `UNSET` 状态。
- **复合主键 `PRIMARY KEY ((pk1, pk2), ck1, ck2)` 分工**：
  - 第一层括号 `(pk1, pk2)` 为**分区键（Partition Key）**：经 Murmur3 哈希决定数据落在哪组节点，**`WHERE` 必须提供完整分区键等值条件**（否则跨全集群节点Scatter-Gather全扫，默认被引擎拒绝，**严禁在线上业务用 `ALLOW FILTERING` 强行绕过**！）；
  - 后续 `ck1, ck2` 为**聚簇列（Clustering Columns）**：决定同一分区内部 SSTable 的物理磁盘排序方向（`WITH CLUSTERING ORDER BY (created_at DESC, order_id DESC)`），仅支持最左前缀等值与最后一列范围比较（或元组比较 `(created_at, order_id) < (?, ?)`）：

```sql
-- 单分区内按聚簇列元组游标深分页（零跨节点扇出，顺序磁盘/内存切片）
SELECT tenant_id, created_at, order_id, status, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-east-01'
  AND (created_at, order_id) < ('2026-10-01 01:30:00+0000', 'ORD-0018')
LIMIT 5;
```

---

## 2. 单分区聚合、`COUNTER` 专用计数表与分区防大宽表分桶 {#aggregation}

- **禁止跨分区大聚合**：CQL 虽提供 `COUNT(*)`、`SUM()`、`AVG()`、`MIN()`、`MAX()`，但协调节点会把所有匹配行拉到单点内存计算——**聚合仅限在已限定单一 `Partition Key`（且分区体积可控）的查询内使用**！
- **高吞吐时间序列必须给分区键加“时间桶”（Time-Bucketing）**：若将物联网表设计为 `PRIMARY KEY (device_id, ts)`，一台高频设备一年的数据会无限堆积进同一个物理大分区（Wide Partition > 100 MB），拖垮 Compaction 与节点内存；必须拆为 **`PRIMARY KEY ((device_id, day_bucket), ts)`**！
- **分布式原子计数器**：高并发指标累加使用独立的 `COUNTER` 表（表中除主键列外所有非主键列必须全为 `counter` 类型，通过 `UPDATE api_counters SET req_count = req_count + 1 WHERE ...` 增量更新）。

---

## 3. 查询驱动反范式宽表（无 `JOIN`）与天然每分区 Top-N {#joins-window}

- **无 `JOIN` / 无子查询 / 无窗口函数**：CQL 不支持任何表间 `JOIN`。一对多关系有两种标准建模法：
  1. **静态列（`STATIC`）共享父实体属性**：在同一分区内将客户姓名/等级声明为 `customer_name TEXT STATIC`，同一 `customer_id` 分区的所有订单行共享一份静态列拷贝，一次单分区 `SELECT` 同时取回父信息与最近 N 笔子订单！
  2. **按查询维度冗余多张查询表**（如 `orders_by_customer` 与 `orders_by_id`），在 `BATCH`（仅限保证最终原子性的小批次）或应用侧双写。
- **分组 Top-N**：建表时直接声明 `WITH CLUSTERING ORDER BY (revenue_cents DESC, sku ASC)`，每个分区天然按营收倒序物理排列，`WHERE category = 'storage' LIMIT 2` 即为 `O(1)` 寻址的分组 Top-2！

---

## 4. Cassandra 5.0 SAI 索引、集合局部更新与 LWT 轻量事务 {#json-upsert-fts}

- **Cassandra 5.0 重磅特性：SAI（Storage-Attached Indexing）**：
  - 取代传统高开销二级索引与 SASI，5.0 原生内置 **`CREATE INDEX idx_orders_status_sai ON orders_by_tenant (status) USING 'sai'`**（同时支持数值区间、集合 `CONTAINS` / `CONTAINS KEY`、大小写不敏感文本分析以及高维向量 ANN 检索 `ORDER BY embedding ANN OF [...]`）。
  - **调优铁律**：使用 SAI 查询时，**依然强烈建议同时带上 `Partition Key` 条件**（将检索收敛在单节点单分区内，避免跨全环所有分片广播查询！）。
- **默认 Upsert 语义与 LWT（Lightweight Transactions）**：
  - CQL 的 `INSERT` 与 `UPDATE` 底层**完全等价且默认就是盲写 Upsert**（按主键 + 时间戳 Last-Write-Wins，写前不读磁盘，极快）；
  - 当业务要求严格防重“仅在主键不存在时创建”或 CAS 条件更新时，使用基于 Paxos / Accord 共识的 **`INSERT INTO ... IF NOT EXISTS`** 或 **`UPDATE ... IF version = 3`**（返回 `[applied]` 布尔列；注意 LWT 需 4 轮网络往返，仅用于关键幂等状态机，切勿滥用于全量流水写入）。

---

## 5. 执行计划与链路剖析黄金命令：`TRACING ON` {#explain}

- **为什么没有传统 `EXPLAIN`**：CQL 没有基于代价的多表连接计划器，查询路径在语法解析阶段就由主键与索引结构唯一确定；真正的性能瓶颈在于**协调节点扇出了几个副本、扫过了几个 Memtable/SSTable、跳过了多少墓碑**！
- **开启微秒级分布式追踪**：在 `cqlsh` 中执行 **`TRACING ON;`** 后运行查询（或驱动程序对单次 Statement 开启 `enableTracing()`），直接检视输出的追踪会话表（底层存于 `system_traces.sessions` 与 `system_traces.events`）：
  1. **协调端总耗时与副本扇出**：确认是单分区精确路由还是全环 Range Scan；
  2. **存储引擎读取明细**：紧盯 `Executing single-partition query on ...`、`Read X live rows and Y tombstone cells`（**一旦 `tombstone cells` 飙升立即治理 `NULL` 写入或 TTL 过期堆积**）以及布隆过滤器/键缓存命中状态。

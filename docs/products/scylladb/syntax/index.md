# ScyllaDB (CQL) 常用查询与调优语法

ScyllaDB 2025.2 是基于 C++ Seastar 共享无锁（Shared-Nothing）异步架构重写的高吞吐、低尾延迟宽列数据库，完整兼容 Apache Cassandra（CQL）与 Amazon DynamoDB 生态。由于在节点内部进一步按 **CPU 核心（Shard-per-Core）** 切分数据与内存，ScyllaDB 在分区均衡、二级索引实现、`BYPASS CACHE` 及 `PER PARTITION LIMIT` 等语法上拥有鲜明的工程特性（Cassandra 对照见 [Cassandra 5.0 常用查询语法](/products/cassandra/syntax/)，容器实测结果与分片级追踪见 [示例数据操作](../sample-data-ops)）。

## 1. 墓碑规避、Shard-per-Core 热点防护与游标深分页 {#pagination}

- **避免 `NULL` 产生墓碑**：与 Cassandra 一致，写入 `null` 会在 SSTable 生成墓碑标记拖慢读取合并；省略未赋值列或使用 `TTL` 自动过期（注意大量相同时间点集中过期的 TTL 行同样会形成连续墓碑带）。
- **Shard-per-Core 分区基数铁律**：ScyllaDB 不仅将分区哈希到节点，还会**在单节点内部按 Murmur3 Token 静态映射到某一个具体的 CPU 核心（Shard 0..N）**！若业务只有寥寥几个热点 `Partition Key`（例如按“国家”做分区键，90% 流量都是 `'CN'`），即便机器有 64 核，也只有负责该 Token 的 **1 颗 CPU 核心满载 100%**，其余 63 核闲置！高并发写表务必在分区键引入桶号 `(tenant_id, bucket_id)` 打散到所有 CPU Shard。
- **单分区聚簇列元组游标翻页**：

```sql
SELECT tenant_id, created_at, order_id, status, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-sh-01'
  AND (created_at, order_id) < ('2026-10-01 01:30:00+0000', 'ORD-0018')
LIMIT 5;
```

---

## 2. 单分区聚合、`GROUP BY` 前缀聚合与 **`BYPASS CACHE`** {#aggregation}

- **单分区前缀 `GROUP BY`**：在已限定 `Partition Key` 的前提下，ScyllaDB 支持按聚簇列的最左前缀执行 `GROUP BY` 统计（如按 `(tenant_id)` 分区内的 `quarter_bucket` 聚簇列汇总 `COUNT(*)`、`SUM(total_cents)`、`MAX(latency_ms)`）。
- **ScyllaDB 专属救命子句 `BYPASS CACHE`**：
  - ScyllaDB 不依赖 Linux Page Cache，而是由每个 CPU Shard 自主管理内存行缓存（Row Cache）。当后台跑离线大范围对账或区间扫描查询时，在语句末尾加上 **`BYPASS CACHE`**，即可让本次大扫描绕过 Row Cache 更新，**防止离线批处理冲刷掉在线低延迟点查的热数据缓存**！

```sql
SELECT bucket_15m, COUNT(*) AS req_cnt, MAX(latency_ms) AS max_latency_ms
FROM api_metrics_by_service
WHERE service_name = 'checkout-gw'
GROUP BY bucket_15m
BYPASS CACHE;
```

---

## 3. **`PER PARTITION LIMIT`** 分组 Top-N 与本地物化视图二级索引 {#joins-window}

- **原生 `PER PARTITION LIMIT N`（批量取每组 Top-N 利器！）**：
  - 结合 `WHERE category IN ('compute', 'storage', 'network')` 与聚簇倒序定义 `CLUSTERING ORDER BY (revenue_cents DESC, sku ASC)`，使用 **`PER PARTITION LIMIT 2`** 即可在一次 CQL 请求中直接取回**每个品类排名前 2 的商品**（注意 `IN` 列表元素应控制在个位数以内，避免协调节点向过多分片扇出）。
- **ScyllaDB 全局二级索引的底层真相**：与传统节点本地二级索引不同，ScyllaDB 的 `CREATE INDEX` **底层基于全局分布式物化视图（Materialized View）构建**——按二级索引列等值查询时可直接路由到保存该索引分区的目标节点，无需全集群广播，但高基数或极低基数（如布尔列）二级索引会产生隐藏的视图写放大与热点分区；局部索引（Local Secondary Index）则应将分区键放在索引首列 `CREATE INDEX ON tbl ((tenant_id), status)`，使基础表与索引行共处同一节点同一 CPU Shard！

---

## 4. `FROZEN` / 非冻结集合、LWT 轻量事务与 `TTL` {#json-upsert-fts}

- **集合类型（`SET` / `LIST` / `MAP`）与 JSON**：非冻结集合支持无读增量修改（如 `UPDATE orders_by_tenant SET tags = tags + {'vip'} WHERE ...`）；支持 `SELECT JSON ...` 输出整行 JSON 文档与 `INSERT INTO ... JSON '{...}'`。
- **幂等写入与 LWT（Paxos）**：普通 `INSERT` / `UPDATE` 为天然幂等覆盖（LWW）；强一致防重创建使用 `INSERT INTO ... IF NOT EXISTS`，条件乐观锁更新使用 `UPDATE ... IF status = 'PENDING'`（ScyllaDB 对同分区 LWT 优化了往返开销，但仍仅建议用于关键状态跃迁）。

---

## 5. 执行计划与分片追踪黄金命令：`TRACING ON` {#explain}

- **开启 Shard 级微秒追踪**：在 `cqlsh` 中执行 **`TRACING ON;`** 后运行 CQL，检视 `system_traces` 输出的精细事件流（注意观察每行末尾的 **`[shard X]`** 标识！）：
  1. **核验 CPU Shard 路由**：单分区局部索引查询全程停留在同一个 `[shard 0]` 内微秒级完成，无跨核/跨节点消息转发；
  2. **核验 Row Cache 命中**：观察是直接 `Row cache hit` 内存返回，还是下沉到了 `Querying SSTable` 磁盘合并读取；
  3. **监控 `ALLOW FILTERING` 丢弃率**：若追踪日志中连续出现大量内部页获取而最终产出极少，说明发生了严重的读放大，需补建局部二级索引或物化视图。

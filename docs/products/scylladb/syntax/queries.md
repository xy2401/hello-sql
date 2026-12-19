# 常用查询与 Shard 路由（CQL）

ScyllaDB 将数据在单节点内部进一步按 **CPU 核心（Shard-per-Core）** 切分，使单分区与局部索引查询能稳定停留在单核内存闭环中。本页聚焦 **只读查询（R）**的路由铁律、游标分页、集合/JSON 与二级索引边界；写入与 LWT 见 [写入、LWT 与墓碑/TTL 治理](./writes)，聚合与 `BYPASS CACHE` 见 [前缀聚合、BYPASS CACHE 与 Top-N](./analytics)。

## 1. 墓碑规避、Shard-per-Core 热点防护与游标深分页 {#pagination}

- **避免 `NULL` 产生墓碑**：与 Cassandra 一致，写入 `null` 会在 SSTable 生成墓碑标记拖慢读取合并；省略未赋值列或使用 `TTL` 自动过期（注意大量相同时间点集中过期的 TTL 行同样会形成连续墓碑带）。
- **Shard-per-Core 分区基数铁律**：ScyllaDB 不仅将分区哈希到节点，还会**在单节点内部按 Murmur3 Token 静态映射到某一个具体的 CPU 核心（Shard 0..N）**！若业务只有寥寥几个热点 `Partition Key`（例如按“国家”做分区键，90% 流量都是 `'CN'`），即便机器有 64 核，也只有负责该 Token 的 **1 颗 CPU 核心满载 100%**，其余 63 核闲置！高并发写表务必在分区键引入桶号 **`(tenant_id, bucket_id)`** 打散到所有 CPU Shard（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）。
- **单分区聚簇列元组游标翻页**：

```sql
SELECT tenant_id, created_at, order_id, status, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-sh-01'
  AND (created_at, order_id) < ('2026-10-01 01:30:00+0000', 'ORD-0018')
LIMIT 5;
```

---

## 2. `FROZEN` / 非冻结集合与 JSON 读取 {#json}

- **集合类型（`SET` / `LIST` / `MAP`）**：非冻结集合支持无读增量修改与按元素/键读取；需要把集合整体作为主键/聚簇列组成部分或希望以单块二进制低开销存储时声明为 `FROZEN<...>`（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）。
- **原生 JSON 输出**：支持 **`SELECT JSON ...`** 直接由服务端将整行序列化为 JSON 文档返回。

```sql
-- 输出单分区内最新 5 笔订单的整行 JSON
SELECT JSON order_id, status, total_cents, tags
FROM orders_by_tenant
WHERE tenant_id = 'ten-sh-01'
LIMIT 5;
```

---

## 3. 全局/局部二级索引与检索边界 {#text}

- **ScyllaDB 全局二级索引的底层真相**：与传统节点本地二级索引不同，ScyllaDB 的 `CREATE INDEX` **底层基于全局分布式物化视图（Materialized View）构建**——按二级索引列等值查询时可直接路由到保存该索引分区的目标节点，无需全集群广播；但**高基数或极低基数（如布尔列）的全局二级索引会产生隐藏的视图写放大与热点分区**。
- **局部二级索引（Local Secondary Index）**：将基础表分区键放在索引首列 **`CREATE INDEX ON tbl ((tenant_id), status)`**，即可让基础表与索引行共处**同一节点同一 CPU Shard**，彻底消除跨核与跨节点扇出！
- **文本/全文检索边界**：ScyllaDB 定位为极低尾延迟 OLTP 宽列库，不内置分词全文检索；禁止在线上用 `ALLOW FILTERING` 做模糊扫描，复杂全文或任意子串检索应通过 CDC 同步至专用搜索引擎（跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）。

```sql
-- 推荐：将分区键置于首列创建局部二级索引，使基础表与索引同处一个 CPU Shard
CREATE INDEX idx_orders_local_status
ON orders_by_tenant ((tenant_id), status);

SELECT tenant_id, created_at, order_id, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-sh-01'
  AND status = 'PAID'
LIMIT 10;
```

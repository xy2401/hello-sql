# 常用查询与 SAI 索引（CQL）

CQL（Cassandra Query Language）语法形似 SQL，但查询能力严格受底层物理分区与聚簇排序约束。本页聚焦 Cassandra 5.0 **只读查询（R）**的核心模式，涵盖主键路由铁律、单分区游标分页、集合/JSON 查询以及 5.0 全新 SAI 索引。写入与 LWT 见 [盲写 Upsert、LWT 与墓碑治理](./writes)，聚合与建模见 [时间桶聚合、静态列与分区 Top-N](./analytics)。

## 1. 空值与墓碑红线、主键铁律与单分区游标分页 {#pagination}

- **空值与墓碑（Tombstone）红线**：在 LSM-Tree 追加写架构中，向某列显式插入或更新 `null` 会写入一条 **Tombstone（删除标记）**；单次查询扫过过多墓碑（默认超 `tombstone_failure_threshold = 100000`）时，协调节点直接报错中止查询（写入规避法见 [写入防墓碑](./writes#insert)）。
- **复合主键 `PRIMARY KEY ((pk1, pk2), ck1, ck2)` 分工**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：
  - 第一层括号 `(pk1, pk2)` 为**分区键（Partition Key）**：经 Murmur3 哈希决定数据落在哪组节点，**`WHERE` 必须提供完整分区键等值条件**（否则跨全集群节点 Scatter-Gather 全扫，默认被引擎拒绝，**严禁在线上业务用 `ALLOW FILTERING` 强行绕过**！）；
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

## 2. 集合类型与 JSON 查询 {#json}

- **集合类型（`SET` / `LIST` / `MAP`）过滤**：Cassandra 支持在集合列上建 SAI 索引，随后在单分区查询中使用 `CONTAINS`（检查 Set/List 成员或 Map 值）与 `CONTAINS KEY`（检查 Map 键）（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）。
- **`SELECT JSON` 整行导出**：需要直接向 API 返回 JSON 字符串时，可用 `SELECT JSON` 由服务端将整行序列化为单列 `[json]` 输出。

```sql
-- 1. 结合分区键与 SAI 集合索引，筛选包含特定标签的订单
CREATE INDEX idx_orders_tags_sai ON orders_by_tenant (tags) USING 'sai';

SELECT order_id, status, tags
FROM orders_by_tenant
WHERE tenant_id = 'ten-east-01'
  AND tags CONTAINS 'vip'
LIMIT 10;

-- 2. 直接输出整行 JSON
SELECT JSON order_id, status, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-east-01'
LIMIT 5;
```

---

## 3. Cassandra 5.0 SAI 索引与文本/向量检索 {#text}

- **Cassandra 5.0 重磅特性：SAI（Storage-Attached Indexing）**：取代传统高开销二级索引与 SASI，5.0 原生内置 **`USING 'sai'`**，与 SSTable 生命周期绑定，同时支持数值区间、集合 `CONTAINS` / `CONTAINS KEY`、大小写不敏感文本分析以及高维向量 ANN 检索 **`ORDER BY embedding ANN OF [...]`**（跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）。
- **调优铁律**：使用 SAI 查询时，**依然强烈建议同时带上 `Partition Key` 条件**（将检索收敛在单节点单分区内，避免跨全环所有分片广播查询！）。

```sql
-- 1. 创建 5.0 SAI 索引（支持等值、范围与大小写不敏感文本分析）
CREATE INDEX idx_orders_status_sai
ON orders_by_tenant (status) USING 'sai';

CREATE INDEX idx_docs_title_sai
ON docs_by_tenant (title) USING 'sai'
WITH OPTIONS = { 'case_sensitive': 'false', 'normalize': 'true' };

-- 2. 限定分区键 + SAI 索引查询（避免全环广播）
SELECT tenant_id, created_at, order_id, status
FROM orders_by_tenant
WHERE tenant_id = 'ten-east-01'
  AND status = 'PAID'
LIMIT 10;

-- 3. 5.0 原生向量近似最近邻检索（配合 VECTOR<FLOAT, 1536> 列与 SAI 向量索引）
SELECT doc_id, title
FROM docs_by_tenant
WHERE tenant_id = 'ten-east-01'
ORDER BY embedding ANN OF [0.12, -0.04, 0.88]
LIMIT 5;
```

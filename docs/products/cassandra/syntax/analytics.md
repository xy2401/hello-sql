# 时间桶聚合、静态列与分区 Top-N

Cassandra 是面向高吞吐在线读写设计的分布式宽列存储，**严禁当作分布式 OLAP 引擎做跨全环聚合或表间关联**。本页整理单分区聚合边界、时间桶防宽分区、静态列反范式与聚簇 Top-N 模式。

## 1. 单分区聚合、`COUNTER` 计数表与时间桶防宽分区 {#aggregation}

- **禁止跨分区大聚合**：CQL 虽提供 `COUNT(*)`、`SUM()`、`AVG()`、`MIN()`、`MAX()`，但协调节点会把所有匹配行拉到单点内存计算——**聚合仅限在已限定单一 `Partition Key`（且分区体积可控）的查询内使用**（跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)）。
- **高吞吐时间序列必须给分区键加“时间桶”（Time-Bucketing）**：若将物联网/监控表设计为 `PRIMARY KEY (device_id, ts)`，一台高频设备一年的数据会无限堆积进同一个物理大分区（Wide Partition > 100 MB），拖垮 Compaction 与节点内存；必须拆为 **`PRIMARY KEY ((device_id, day_bucket), ts)`**！
- **分布式原子计数器**：高并发指标累加使用独立的 `COUNTER` 表（除主键列外所有非主键列必须全为 `counter` 类型）。

```sql
-- 1. 时间桶建表：将单设备数据按天切分，控制单分区物理体积
CREATE TABLE device_metrics (
  device_id TEXT,
  day_bucket TEXT,
  ts TIMESTAMP,
  latency_ms INT,
  PRIMARY KEY ((device_id, day_bucket), ts)
) WITH CLUSTERING ORDER BY (ts DESC);

-- 2. 单分区可控范围内的聚合统计
SELECT COUNT(*) AS samples, AVG(latency_ms) AS avg_ms, MAX(latency_ms) AS max_ms
FROM device_metrics
WHERE device_id = 'dev-01' AND day_bucket = '2026-10-01';
```

---

## 2. 查询驱动反范式宽表（无 `JOIN`）与静态列 {#joins}

CQL **不支持任何表间 `JOIN`、子查询或通用窗口函数**（跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)）。一对多关系有两种标准建模法：

1. **静态列（`STATIC`）共享父实体属性**：在同一分区内将客户姓名/等级声明为 `customer_name TEXT STATIC`，同一 `customer_id` 分区的所有订单行共享一份静态列拷贝，一次单分区 `SELECT` 同时取回父信息与最近 N 笔子订单！
2. **按查询维度冗余多张查询表**：例如同时维护 `orders_by_customer` 与 `orders_by_id`，在 `BATCH`（仅限保证最终原子性的小批次）或应用侧双写。

```sql
-- 利用 STATIC 列在单分区内共享客户属性，一次查询取回客户信息与最近 5 笔订单
CREATE TABLE orders_by_customer (
  customer_id TEXT,
  customer_name TEXT STATIC,
  customer_tier TEXT STATIC,
  created_at TIMESTAMP,
  order_id TEXT,
  total_cents INT,
  PRIMARY KEY ((customer_id), created_at, order_id)
) WITH CLUSTERING ORDER BY (created_at DESC, order_id DESC);

SELECT customer_name, customer_tier, order_id, total_cents
FROM orders_by_customer
WHERE customer_id = 'C-101'
LIMIT 5;
```

---

## 3. 天然每分区 Top-N {#window}

- **把排序成本前置到写入与物理布局**：建表时直接声明 **`WITH CLUSTERING ORDER BY (revenue_cents DESC, sku ASC)`**，同一 `category` 分区内的商品在 SSTable 中天然按营收倒序物理排列，查询 `WHERE category = 'storage' LIMIT 2` 即为 `O(1)` 寻址的分组 Top-2（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）。

```sql
-- 按分区聚簇倒序物理排列，O(1) 寻址读取单品类 Top-2
CREATE TABLE category_revenue_rank (
  category TEXT,
  revenue_cents BIGINT,
  sku TEXT,
  title TEXT,
  PRIMARY KEY ((category), revenue_cents, sku)
) WITH CLUSTERING ORDER BY (revenue_cents DESC, sku ASC);

SELECT category, sku, title, revenue_cents
FROM category_revenue_rank
WHERE category = 'storage'
LIMIT 2;
```

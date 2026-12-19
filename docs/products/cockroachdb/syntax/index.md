# CockroachDB 常用查询与调优语法

CockroachDB 是兼容 PostgreSQL 通信协议、默认提供**可串行化（`SERIALIZABLE`）强一致隔离级别**的分布式 SQL 数据库（底层基于多副本 Raft 与 Pebble KV 引擎）。本页梳理 CockroachDB 25.2 在分布式键设计、游标翻页、时间分桶、`AS OF SYSTEM TIME` 历史免锁读、`JSONB` 倒排索引、原生 `UPSERT ... RETURNING` 与 `EXPLAIN ANALYZE` KV Span 剖析中的工程准则（单机 PG 对照见 [PostgreSQL 常用查询语法](/products/postgresql/syntax/)，横向矩阵见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测结果与执行计划见 [示例数据操作](../sample-data-ops)）。

## 1. 空值规则、UUID/哈希分片键与行值游标深分页 {#pagination}

- **空值排序（注意与 PostgreSQL 的关键分叉！）**：
  - 标准单机 PostgreSQL 默认 `ASC` 把 `NULL` 置底，而 **CockroachDB 将 `NULL` 视为低于一切非空值的最小元素（即 `ASC` 默认 `NULLS FIRST`、`DESC` 默认 `NULLS LAST`）**，以保持底层字节序 KV 索引编码在正反向扫描上的一致性！跨库迁移需固定落点时务必显式声明 `NULLS FIRST` / `NULLS LAST`。
  - 空串 `''` 与 `NULL` 严格区分；空值安全比较支持标准 `IS NOT DISTINCT FROM`；默认字符串比较区分大小写（不区分大小写用 `ILIKE` 或排序规则）。
- **分布式主键与二级索引热点规避**：严禁用单调自增序列 `SERIAL` 作为高并发写表主键（所有新写入集中打向最后一个 Range）；优先使用 **`UUID DEFAULT gen_random_uuid()`**，或对有序时间戳索引启用 **Hash-Sharded Index**（`USING HASH`）。
- **行值游标深分页**：原生支持 `(created_at, id) < ($1, $2)` 行值比较，在分布式 Range 上精准剪枝 KV Span：

```sql
-- 复合索引：INDEX idx_orders_cursor (status ASC, created_at DESC, id DESC) STORING (customer_id, coupon_code, total_cents)
SELECT id, customer_id, status, coupon_code, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND coupon_code IS NOT DISTINCT FROM NULL
  AND (created_at, id) < ('2026-10-01 07:00:00+00'::timestamptz, 840)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. 条件聚合、`date_trunc` / 步长规整与 `generate_series` 空桶补零 {#aggregation}

- **条件聚合与近似去重**：原生支持 SQL 标准 `COUNT(*) FILTER (WHERE ...)`；无内置 HLL 函数时对高基数列可结合预聚合表或分布式向量化引擎执行 `COUNT(DISTINCT)`。
- **时间/数值分桶与空桶补零**：支持 `date_trunc` 及基于 Unix 秒级时间戳步长取整（或 `width_bucket` 数值分档），搭配 `generate_series` 生成连续时间轴后 `LEFT JOIN` 补 0：

```sql
WITH spine AS (
  SELECT generate_series(
    '2026-10-01 00:00:00+00'::timestamptz,
    '2026-10-01 01:45:00+00'::timestamptz,
    INTERVAL '15 minutes'
  ) AS bucket
),
agg AS (
  SELECT
    to_timestamp(floor(extract(epoch FROM created_at) / 900) * 900) AS bucket,
    count(*) AS total_requests,
    count(*) FILTER (WHERE http_status >= 500) AS error_5xx,
    round(avg(latency_ms)::numeric, 1) AS avg_latency_ms
  FROM api_logs
  WHERE created_at >= '2026-10-01 00:00:00+00'
    AND created_at <  '2026-10-01 02:00:00+00'
  GROUP BY 1
)
SELECT
  s.bucket,
  COALESCE(a.total_requests, 0) AS total_requests,
  COALESCE(a.error_5xx, 0) AS error_5xx,
  a.avg_latency_ms
FROM spine AS s
LEFT JOIN agg AS a USING (bucket)
ORDER BY s.bucket;
```

---

## 3. `LATERAL`、Lookup Join、`STORING` 覆盖索引与窗口 Top-N {#joins-window}

- **关联与覆盖索引（`STORING`）**：
  - 完整支持 `FULL OUTER JOIN`、`LEFT JOIN LATERAL (...) ON TRUE` 与 `WITH RECURSIVE`。
  - 在分布式 KV 架构中，二级索引回主表（Index Join）意味着额外的跨节点 RPC！高频读查询务必在二级索引上用 **`STORING (col1, col2)`**（等价于 SQL 标准 `INCLUDE`）覆盖查询所需投影列，消除回表 RPC。
- **分组 Top-N 与 `DISTINCT ON`**：分组 Top-1 首选 `SELECT DISTINCT ON (device_id) ... ORDER BY device_id, ts DESC`；通用 Top-N 使用 CTE + `ROW_NUMBER() OVER (PARTITION BY ...)`。
- **`AS OF SYSTEM TIME` 有界陈旧免锁读**：报表与大盘分析查询若允许数秒延迟，附加 **`AS OF SYSTEM TIME follower_read_timestamp()`**（或 `'-5s'`）即可直接就近读取本地 Follower 副本的 MVCC 历史快照，完全不争抢在线写入锁！

```sql
-- 1. LATERAL 横向取每位 VIP 客户金额最高前 2 笔订单
SELECT c.id, c.name, o.id AS order_id, o.total_cents
FROM customers AS c
LEFT JOIN LATERAL (
  SELECT id, total_cents
  FROM orders
  WHERE customer_id = c.id AND status = 'PAID'
  ORDER BY total_cents DESC, id DESC
  LIMIT 2
) AS o ON TRUE
WHERE c.tier = 'VIP';
```

---

## 4. `JSONB` 倒排索引、原生 `UPSERT` 与 `SERIALIZABLE` 重试铁律 {#json-upsert-fts}

- **`JSONB` 提取、展开与倒排索引**：
  - 支持 `->`、`->>`、`@>`（包含）、`?|` / `?&` 及 `LEFT JOIN LATERAL jsonb_array_elements(...) ON TRUE` 保留空数组展开；
  - 建索引写 `CREATE INVERTED INDEX idx_payload_inv ON orders (payload)`（或复合倒排索引 `(status, payload)`），可直接用 `@>` 加速对象与数组包含过滤。
- **两种幂等写入语法（`UPSERT` vs `ON CONFLICT`）**：
  - **`UPSERT INTO tbl (pk, a, b) VALUES (...) RETURNING *`**：CockroachDB 专有快捷语法——当写入提供全部表列且仅按主键盲写覆盖时，引擎无需先读旧行，**只需一次 KV 写批次，吞吐显著高于先读后写**！
  - **`INSERT INTO tbl ... ON CONFLICT (k) DO UPDATE SET cnt = tbl.cnt + EXCLUDED.cnt RETURNING *`**：需要基于旧值做增量计算（如累加库存/配额）或命中二级唯一约束时使用。
- **客户端事务重试（`40001`）**：因默认运行在最严格的 `SERIALIZABLE` 隔离级别，高并发写冲突会返回 SQLSTATE `40001`（`restart transaction`），业务连接池必须封装幂等事务重试循环。

---

## 5. 执行计划黄金命令：`EXPLAIN ANALYZE` {#explain}

- **预估 vs 实测命令**：`EXPLAIN <sql>`（或 `EXPLAIN (OPT, VERBOSE)`）不执行语句，展示代价优化器选定的 KV Span 与是否触发回表 `index join`；**`EXPLAIN ANALYZE <sql>`** 真实运行并返回每个分布式算子的精确耗时与 KV 交互统计。
- **核心关注指标**：
  1. **`spans`**：`LIMITED SCAN` / 精确区间代表索引前缀剪枝生效，`FULL SCAN` 代表全表 Range 扫描。
  2. **`KV time`、`rows decoded`、`batches`、`regions`**：核验实际从存储层解码了多少 KV 键值对、发起了几次跨节点 Batch RPC。
  3. **是否存在非预期的 `index join`**：高频点查/列表查询若出现高基数 `index join`，优先通过 `STORING (...)` 改造为单趟覆盖扫描。

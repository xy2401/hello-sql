# 常用查询、游标分页、JSONB 倒排索引与模糊检索

本页聚焦 CockroachDB 25.2 最高频的**只读查询（R）**模式，重点标出与单机 PostgreSQL 不同的 `NULL` 排序规则、分布式行值游标剪枝、`AS OF SYSTEM TIME` 有界陈旧免锁读以及 `JSONB` 倒排索引。防热点写入、原生 `UPSERT` 与 `40001` 重试铁律见 [新增、更新、Upsert 与删除](./writes)。

## 1. 空值排序分叉、行值游标与 `AS OF SYSTEM TIME` {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **空值排序（注意与 PostgreSQL 的关键分叉！）**：
  - 标准单机 PostgreSQL 默认 `ASC` 把 `NULL` 置底，而 **CockroachDB 将 `NULL` 视为低于一切非空值的最小元素（即 `ASC` 默认 `NULLS FIRST`、`DESC` 默认 `NULLS LAST`）**，以保持底层字节序 KV 索引编码在正反向扫描上的一致性！跨库迁移需固定落点时务必显式声明 `NULLS FIRST` / `NULLS LAST`。
  - 空串 `''` 与 `NULL` 严格区分；空值安全比较支持标准 `IS NOT DISTINCT FROM`；默认字符串比较区分大小写（不区分大小写用 `ILIKE` 或排序规则）。
- **行值游标深分页**：原生支持 `(created_at, id) < ($1, $2)` 行值比较，在分布式 Range 上精准剪枝 KV Span，搭配 `STORING (...)` 覆盖索引可彻底免去回表 RPC。
- **`AS OF SYSTEM TIME` 有界陈旧免锁读**：报表与大盘分析查询若允许数秒延迟，附加 **`AS OF SYSTEM TIME follower_read_timestamp()`**（或 `'-5s'`）即可直接就近读取本地 Follower 副本的 MVCC 历史快照，完全不争抢在线写入锁！

```sql
-- 1. 复合覆盖索引：INDEX idx_orders_cursor (status ASC, created_at DESC, id DESC) STORING (customer_id, coupon_code, total_cents)
SELECT id, customer_id, status, coupon_code, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND coupon_code IS NOT DISTINCT FROM NULL
  AND (created_at, id) < ('2026-10-01 07:00:00+00'::timestamptz, 840)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- 2. 有界陈旧免锁读：就近读取本地 Follower 副本历史快照，不阻塞在线写入
SELECT status, count(*) AS cnt
FROM orders AS OF SYSTEM TIME follower_read_timestamp()
WHERE created_at >= now() - INTERVAL '1 hour'
GROUP BY status;
```

---

## 2. `JSONB` 提取、展开与倒排索引 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **`JSONB` 提取与展开**：支持 `->`、`->>`、`@>`（包含）、`?|` / `?&` 及 `LEFT JOIN LATERAL jsonb_array_elements(...) ON TRUE` 保留空数组展开。
- **倒排索引（`INVERTED INDEX`）**：建索引写 `CREATE INVERTED INDEX idx_payload_inv ON orders (payload)`（或复合倒排索引 `(status, payload)`），可直接用 `@>` 加速对象与数组包含过滤。

```sql
-- 复合倒排索引：先按 status 缩窄 KV Range，再按 JSONB 包含关系匹配
CREATE INVERTED INDEX idx_orders_status_payload ON orders (status, payload);

SELECT id, payload->>'channel' AS channel
FROM orders
WHERE status = 'PAID'
  AND payload @> '{"items": [{"sku": "A100"}]}';
```

---

## 3. 模糊匹配与 Trigram 倒排索引 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **前缀 `LIKE 'abc%'`**：按默认字节序排序的文本列可直接走二级索引范围扫描（Span 剪枝）。
- **任意子串 `%abc%` 与正则**：CockroachDB 内置 Trigram 倒排索引（`USING GIN (col gin_trgm_ops)`），可加速 `ILIKE '%keyword%'` 与正则检索，避免大表全 Range 扫描。

```sql
-- 使用内置 Trigram 倒排索引加速子串模糊匹配
CREATE INVERTED INDEX idx_articles_title_trgm ON articles (title gin_trgm_ops);

SELECT id, title
FROM articles
WHERE title ILIKE '%游标分页%'
LIMIT 20;
```

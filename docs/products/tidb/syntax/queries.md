# 常用查询、游标分页、JSON 多值索引与快照读

本页聚焦 TiDB 8.5 LTS 最高频的**只读查询（R）**模式，涵盖空值与排序规则、分布式游标深分页、MVCC 历史快照读、JSON 多值索引以及模糊检索。写入热点规避、Upsert 与 `BATCH DELETE` 见 [新增、更新、Upsert 与删除](./writes)。

## 1. 空值语义、分布式游标深分页与历史快照读 {#pagination}

跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)。

- **空值与排序规则**：继承 MySQL 行为——`NULL` 默认 **`ASC` 置顶、`DESC` 置底**，不支持 `NULLS FIRST / LAST`（需用 `ORDER BY (col IS NULL), col`）；空串 `''` 与 `NULL` 严格区分；空值安全相等用 `<=>`。新建集群默认开启 New Collation 框架（`utf8mb4_bin` 区分大小写，`utf8mb4_0900_ai_ci` 不区分大小写与重音）。
- **深分页红线**：`LIMIT 20 OFFSET 100000` 会迫使各 TiKV Region 均扫描前 `100020` 行汇总到 TiDB 计算节点归并丢弃，RPC 流量倍增；务必改用复合索引行值游标 `(created_at, id) < (?, ?)`。
- **MVCC 历史快照读与 Follower Read**：在 GC 生命周期（`tidb_gc_life_time`）窗口内，可直接用 `SELECT * FROM orders AS OF TIMESTAMP '2026-10-01 08:00:00'` 免锁读取任意历史时刻快照（常用于误操作后快速找回数据），或开启 `SET SESSION tidb_replica_read = 'follower'` 将分析读路由至 Follower 节点。

```sql
-- 1. 复合索引行值游标深分页：INDEX idx_orders_cursor (status, created_at DESC, id DESC)
SELECT id, customer_id, status, coupon_code, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND coupon_code <=> NULL
  AND (created_at, id) < ('2026-10-01 07:00:00', 840)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- 2. MVCC 历史快照读（在 tidb_gc_life_time 窗口内免锁读取指定时刻快照）
SELECT id, status, total_cents
FROM orders AS OF TIMESTAMP '2026-10-01 08:00:00'
WHERE id = 840;
```

---

## 2. JSON 提取与多值索引 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

- **JSON 提取与包含查询**：支持 `col->'$.a'`、`col->>'$.a'`、`JSON_CONTAINS`、`MEMBER OF`。
- **多值索引加速数组过滤**：TiDB 6.6+ 支持与 MySQL 8.0 兼容的 **多值索引 `INDEX idx_tags ((CAST(tags->'$' AS CHAR(32) ARRAY)))`** 加速数组标签过滤。
- **数组展开边界**：TiDB 暂未完整内置通用 `JSON_TABLE` 表函数，数组展开建议在写入侧拆分子表或在应用层反序列化。

```sql
-- 定义多值索引并使用 MEMBER OF 命中索引过滤数组标签
CREATE INDEX idx_articles_tags
ON articles ((CAST(tags->'$' AS CHAR(32) ARRAY)));

SELECT id, title
FROM articles
WHERE 'tidb' MEMBER OF (tags->'$');
```

---

## 3. 排序规则、模糊匹配与正则 {#text}

跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)。

- **前缀 `LIKE 'abc%'`**：当列排序规则与查询条件一致且无前导通配符时，可下推至 TiKV 索引范围扫描（`IndexRangeScan`）。
- **中缀 `%abc%` 与正则 `REGEXP`**：前导通配符与正则无法命中 B-tree 索引，但在 TiDB 中过滤算子会下推至各 TiKV Region 并行扫描，大表全文检索建议结合外部搜索引擎（如 Elasticsearch / OpenSearch）或按业务键大幅收敛范围后再过滤。

```sql
-- 命中前缀索引的模糊查询（避免前导 % 触发全 Region 扫）
SELECT id, order_no, created_at
FROM orders
WHERE order_no LIKE 'ORD-202610%'
ORDER BY order_no
LIMIT 50;
```

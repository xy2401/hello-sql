# TiDB 常用查询与调优语法

TiDB 是高度兼容 MySQL 8.0 协议与语法的云原生分布式 NewSQL 数据库（底层基于分片 KV 引擎 TiKV 与列存副本 TiFlash）。本页聚焦 TiDB 8.5 LTS 在分布式热点规避、游标翻页、Coprocessor 下推聚合、窗口与递归 CTE、多值 JSON 索引及 `EXPLAIN ANALYZE` 跨节点耗时诊断中的高频准则（单机 MySQL 对照见 [MySQL 8.4 常用查询语法](/products/mysql/syntax/)，横向矩阵见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测结果与执行计划见 [示例数据操作](../sample-data-ops)）。

## 1. 空值语义、写热点规避与分布式游标深分页 {#pagination}

- **空值与排序规则**：继承 MySQL 行为——`NULL` 默认 **`ASC` 置顶、`DESC` 置底**，不支持 `NULLS FIRST / LAST`（需用 `ORDER BY (col IS NULL), col`）；空串 `''` 与 `NULL` 严格区分；空值安全相等用 `<=>`。新建集群默认开启 New Collation 框架（`utf8mb4_bin` 区分大小写，`utf8mb4_0900_ai_ci` 不区分大小写与重音）。
- **分布式主键铁律（禁盲用单调 `AUTO_INCREMENT`）**：TiKV 按主键区间切分 Region，单调自增主键会让高并发新写入全部涌向最后一个 Region 造成单点写热点！无严格连续号要求的主键应优先声明 **`BIGINT PRIMARY KEY AUTO_RANDOM`**（打散高位前缀）或复合业务键加 `SHARD_ROW_ID_BITS`。
- **深分页红线**：`LIMIT 20 OFFSET 100000` 会迫使各 TiKV Region 均扫描前 `100020` 行汇总到 TiDB 计算节点归并丢弃，RPC 流量倍增；务必改用复合索引行值游标 `(created_at, id) < (?, ?)`：

```sql
-- 复合索引：INDEX idx_orders_cursor (status, created_at DESC, id DESC)
SELECT id, customer_id, status, coupon_code, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND coupon_code <=> NULL
  AND (created_at, id) < ('2026-10-01 07:00:00', 840)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. Coprocessor 下推聚合、去重与时间分桶补零 {#aggregation}

- **条件聚合与下推（Pushdown）**：不支持 `FILTER (WHERE ...)`，使用 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)`；确保 `WHERE` 与聚合表达式属于支持下推到 `cop[tikv]` / `cop[tiflash]` 的内置函数清单，避免全量原表数据拉回 `root`（TiDB Server 节点）聚合。
- **高基数去重**：小规模用 `COUNT(DISTINCT col)`；超大数据集在开启 TiFlash 列存副本与 MPP 模式后，优化器会自动采用多阶段分布式 Shuffle Hash Aggregation。
- **时间分桶与空桶补零**：利用 `FLOOR(UNIX_TIMESTAMP(ts) / 900) * 900` 对齐 15 分钟刻度，配合 `WITH RECURSIVE` 生成连续时间轴 `LEFT JOIN` 补 0：

```sql
WITH RECURSIVE buckets AS (
  SELECT CAST('2026-10-01 00:00:00' AS DATETIME) AS bucket
  UNION ALL
  SELECT TIMESTAMPADD(MINUTE, 15, bucket)
  FROM buckets
  WHERE bucket < '2026-10-01 01:45:00'
)
SELECT
  b.bucket,
  COALESCE(COUNT(l.id), 0) AS total_requests,
  COALESCE(SUM(CASE WHEN l.http_status >= 500 THEN 1 ELSE 0 END), 0) AS error_5xx
FROM buckets AS b
LEFT JOIN api_logs AS l
  ON l.created_at >= b.bucket
 AND l.created_at < TIMESTAMPADD(MINUTE, 15, b.bucket)
GROUP BY b.bucket
ORDER BY b.bucket;
```

---

## 3. 分布式 Join 算子选择、递归 CTE 与窗口 Top-N {#joins-window}

- **关联与分布式 Join Hint**：
  - 不支持 `FULL OUTER JOIN` 与 `LATERAL` 派生表（每组取前 N 条统一改用窗口函数 `ROW_NUMBER()` 派生表）。
  - TiDB 提供三类核心物理关联算子：**`HashJoin`**（吞吐高，适合中小表关联大表）、**`IndexJoin` / `IndexHashJoin`**（`/*+ INL_JOIN(inner_tbl) */`，适合驱动表结果集小且内表关联键有索引的点查扩展）、**`MergeJoin`**（两侧均按关联键有序）。
- **递归 CTE**：TiDB 5.1+ 支持标准 `WITH RECURSIVE`（不支持 `CYCLE` 子句，需在 `WHERE` 中结合 `LOCATE` 路径串与深度上限防死循环，受系统变量 `cte_max_recursion_depth` 保护）。
- **分组 Top-N 窗口函数**：完整支持 `ROW_NUMBER()`、`RANK()`、`LEAD/LAG` 与 `ROWS/RANGE` 窗口帧（不支持 `QUALIFY` 与 `IGNORE NULLS`）。

```sql
SELECT category, sku, product_name, revenue_cents, rn
FROM (
  SELECT
    category, sku, product_name, revenue_cents,
    ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue_cents DESC, sku ASC) AS rn
  FROM product_sales
) AS ranked
WHERE rn <= 2
ORDER BY category, rn;
```

---

## 4. JSON 多值索引、分布式事务 Upsert 与快照读 {#json-upsert-fts}

- **JSON 提取与多值索引**：支持 `col->'$.a'`、`col->>'$.a'`、`JSON_CONTAINS`、`MEMBER OF`；TiDB 6.6+ 支持与 MySQL 8.0 兼容的 **多值索引 `INDEX idx_tags ((CAST(tags->'$' AS CHAR(32) ARRAY)))`** 加速数组标签过滤（注：TiDB 暂未完整内置通用 `JSON_TABLE` 表函数，数组展开建议在写入侧拆分子表或应用层反序列化）。
- **幂等 Upsert 与悲观事务模型**：
  - 默认启用**悲观事务模式**（行为贴近 MySQL InnoDB 行锁），幂等写入使用 `INSERT INTO ... VALUES (...) ON DUPLICATE KEY UPDATE col = VALUES(col)`（注意与 MySQL 8.4 的分叉：TiDB 8.5 暂未支持 `INSERT ... AS new` 行别名，仍使用 `VALUES(col)`，且不支持 `RETURNING`）；
  - 单语句超大批量写入若超过 `tidb_mem_quota_query` 或单事务大小上限（`txn-total-size-limit`），应按每批 500～2,000 行切分事务，或对历史冷数据清理使用原生 **`BATCH ON id LIMIT 1000 DELETE FROM ...`** 非事务分批语句。
- **MVCC 历史快照读（免闪回恢复误操作）**：在 GC 生命周期（`tidb_gc_life_time`）窗口内，可直接用 `SELECT * FROM orders AS OF TIMESTAMP '2026-10-01 08:00:00'` 免锁读取任意历史时刻快照，或开启 `SET SESSION tidb_replica_read = 'follower'` 将分析读路由至 Follower 节点。

---

## 5. 执行计划黄金命令：`EXPLAIN ANALYZE` {#explain}

- **预估 vs 实测命令**：`EXPLAIN <sql>` 查看逻辑/物理算子与预估 `estRows`；**`EXPLAIN ANALYZE <sql>`** 真实运行语句并返回分布式全链路指标。
- **核心诊断列（阅读 TiDB 计划的四把钥匙）**：
  1. **`estRows` vs `actRows`**：若相差十倍以上，说明统计信息陈旧或直方图缺失，执行 `ANALYZE TABLE tbl` 刷新。
  2. **`task` 列（`root` vs `cop[tikv]` / `cop[tiflash]`）**：确认过滤 `Selection` 与预聚合 `StreamAgg`/`HashAgg` 是否成功下推到了 `cop[tikv]`，而非在 `root` 节点单点硬算。
  3. **`execution info`**：关注 `time`（累计墙钟时间）、`loops`、`cop_task: {num, max, proc_keys}` 以及 `rocksdb: {key_skipped_count, block: {cache_hit_count}}`（若 `key_skipped_count` 远大于 `actRows`，常见于大量近期删除/更新留下的 MVCC 历史版本扫描）。
  4. **`memory` 与 `disk`**：识别单查询内存峰值与是否触发临时磁盘落盘（Spill）。

# PostgreSQL 常用查询与调优语法

本页按日常研发与线上排障的 5 大核心场景，汇总 PostgreSQL（重点覆盖 PG 14 ～ PG 19 演进边界）的标准高频写法与优化器踩坑红线。跨引擎横向对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测结果与执行计划见 [示例数据操作](../sample-data-ops)，部分基础语法可在 [PGlite 浏览器实验台](/playground/pglite) 直接验证。

## 1. 筛选、空值排序、大小写与深分页 {#pagination}

- **`NULL` 排序与安全相等**：PostgreSQL 默认 **`ASC` 置底（视 `NULL` 大于非空值）、`DESC` 置顶**，原生支持 `NULLS FIRST` / `NULLS LAST`（须与索引定义中的 `NULLS` 方向一致才能免排序扫描）。空串 `''` 与 `NULL` 严格区分；空值安全比较使用 `IS NOT DISTINCT FROM`（不等于用 `IS DISTINCT FROM`）。
- **大小写规则**：默认 `=` 与 `LIKE` 区分大小写（不区分大小写可用 `ILIKE`，或 PostgreSQL 18 起对非确定性 ICU Collation 原生支持的 `LIKE`）。
- **行值游标分页与绑定参数类型陷阱**：深分页优先使用行值构造器 `(ts, id) < (:ts, :id)` 配合复合索引；**务必显式对齐绑定参数类型**（如 `:ts::timestamptz`、`:id::bigint`），否则跨类型比较（如 `timestamp` 列对比 `timestamptz` 参数）会令优化器退化为索引扫描后的回表重检。
- **`NOT IN` 陷阱**：`WHERE dept_id NOT IN (SELECT dept_id FROM archived)` 只要子查询产出一行 `NULL`，整条语句恒返回 **0 行**；一律改写为 `NOT EXISTS`。

```sql
-- 配套复合索引：CREATE INDEX idx_orders_cursor ON orders (status, created_at DESC, id DESC);
SELECT id, order_no, total_cents, created_at
FROM orders
WHERE status = 'PAID'
  AND (created_at, id) < ('2026-10-01T12:00:00Z'::timestamptz, 900421::bigint)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. 条件聚合、近似去重与分桶补零 {#aggregation}

- **单趟条件聚合**：PostgreSQL 9.4+ 原生支持 SQL 标准 `FILTER (WHERE ...)`，比 `SUM(CASE WHEN ...)` 更清晰且可用于任意聚合函数（含 `AVG`、`ARRAY_AGG`）。
- **高基数近似去重**：内核无内置 HLL，超大规模 UV 统计需启用 `postgresql-hll` 等扩展（`hll_cardinality(hll_add_agg(hll_hash_bigint(user_id)))`）。
- **时间/数值分桶与空桶补零**：
  - 固定步长时间对齐用 PG 14+ `date_bin(stride, source, origin)`（**注意 `date_bin` 不支持 `'1 month'` / `'1 year'` 等变长日历单位**，自然月/年截断仍用 `date_trunc`）；
  - 数值分桶用 `width_bucket(val, min, max, count)` 或自定义边界数组 `width_bucket(val, ARRAY[0, 60, 80, 90, 100])`；
  - 空桶补零标准模式为 `generate_series(...)` 生成刻度轴后 `LEFT JOIN` 业务表 + `COALESCE`。

```sql
-- 按 15 分钟分桶统计请求总数、5xx 错误数，并对无流量时段自动补 0
WITH spine AS (
  SELECT gs AS bucket
  FROM generate_series(
    TIMESTAMPTZ '2026-10-01 00:00:00+08',
    TIMESTAMPTZ '2026-10-01 05:45:00+08',
    INTERVAL '15 minutes'
  ) AS gs
),
agg AS (
  SELECT
    date_bin('15 minutes', created_at, TIMESTAMPTZ '2026-01-01 00:00:00+08') AS bucket,
    COUNT(*) AS total_cnt,
    COUNT(*) FILTER (WHERE http_status >= 500) AS err_cnt
  FROM api_logs
  WHERE created_at >= TIMESTAMPTZ '2026-10-01 00:00:00+08'
    AND created_at <  TIMESTAMPTZ '2026-10-01 06:00:00+08'
  GROUP BY 1
)
SELECT
  spine.bucket,
  COALESCE(agg.total_cnt, 0) AS total_cnt,
  COALESCE(agg.err_cnt, 0) AS err_cnt
FROM spine
LEFT JOIN agg USING (bucket)
ORDER BY spine.bucket;
```

---

## 3. 横向关联、CTE 防环与窗口 Top-N {#joins-window}

- **`LATERAL` 与 `DISTINCT ON`**：每行父记录取子表前 `K` 条用 `LEFT JOIN LATERAL (...) ON TRUE`；单表每组取最新 **Top-1** 首选专有语法 `SELECT DISTINCT ON (device_id) ... ORDER BY device_id, ts DESC`。
- **CTE 物化与 `CYCLE` 防环**：PG 12+ 对仅被引用 1 次的非递归 CTE 默认内联以允许谓词下推，可显式写 `AS MATERIALIZED` / `AS NOT MATERIALIZED` 控制；PG 14+ 递归 CTE 原生支持 `CYCLE id SET is_cycle USING path` 自动检测脏数据环路。
- **窗口帧陷阱与 `IGNORE NULLS`**：
  - 带 `ORDER BY` 的窗口函数默认帧是 `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`，直接用 `LAST_VALUE` 只会拿到当前行！
  - **PostgreSQL 19+ 原生支持窗口 `IGNORE NULLS`**；在 PG 18 及更早版本中做前向填充（LOCF），用非空计数 `COUNT(val) OVER (...)` 划分段落后再套一层 `MAX(val) OVER (PARTITION BY seg)`：

```sql
-- 1. 分组 Top-1：取每个传感器最新一条上报记录（配合 (device_id, reported_at DESC) 索引）
SELECT DISTINCT ON (device_id)
  device_id, reported_at, payload
FROM device_heartbeats
ORDER BY device_id, reported_at DESC;

-- 2. PG ≤18 前向填充（LOCF）标准写法（PG 19+ 可直接写 LAST_VALUE(val) IGNORE NULLS OVER (...)）
WITH segmented AS (
  SELECT
    ts, metric_val,
    COUNT(metric_val) OVER (ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS seg
  FROM metric_samples
)
SELECT ts, metric_val, MAX(metric_val) OVER (PARTITION BY seg) AS filled_val
FROM segmented
ORDER BY ts;
```

---

## 4. JSONB 索引、并发 Upsert 与全文检索 {#json-upsert-fts}

- **JSONB 展开与单元素多条件匹配**：
  - 保留空数组父行的展开写法：`LEFT JOIN LATERAL jsonb_array_elements(doc->'items') AS item ON TRUE`（PG 17+ 亦支持标准 `JSON_TABLE`）。
  - 同元素多条件检索必须使用 SQL/JSON path **操作符 `@?` 或 `@@`** 配合 `GIN (doc jsonb_path_ops)` 索引；**切忌写成 `doc->>'k' = 'v'` 或 `jsonb_path_exists(doc, ...)` 函数形式，这两者均不会走 GIN 索引！**
- **幂等 Upsert、批量防死锁与 PG 18 `RETURNING OLD/NEW`**：
  - `INSERT ... ON CONFLICT (k) DO UPDATE` 采用推测插入机制，冲突转更新不会留下额外死元组；**批量多行 Upsert 前务必在应用层或子查询中先按冲突键升序排序**，避免并发事务交叉加锁触发死锁。
  - PG 17 起 `MERGE` 支持 `RETURNING`；**PG 18 起 `INSERT / UPDATE / DELETE / MERGE` 支持在 `RETURNING` 中直接访问 `OLD.*` 与 `NEW.*`**。
  - 局部更新 JSONB 推荐用 `jsonb_set_lax(..., 'return_target')`，防止传入 SQL `NULL` 时意外把整列 JSONB 置为 `NULL`。
- **模糊与全文检索**：非 `C` 排序规则下前缀 `LIKE 'abc%'` 须建 `CREATE INDEX ... (col text_pattern_ops)`；任意子串 `%abc%` 与正则建 `pg_trgm` (`USING GIN (col gin_trgm_ops)`)；自然语言全文用 `tsvector` + GIN（中文需配合 `pg_jieba` / `zhparser` 扩展）。

```sql
-- 命中 jsonb_path_ops GIN 索引的数组单元素多条件查询
CREATE INDEX idx_orders_payload_gin ON orders USING GIN (payload jsonb_path_ops);

SELECT id
FROM orders
WHERE payload @? '$.items[*] ? (@.sku == "A100" && @.qty >= 2)';

-- PG 18：并发幂等 Upsert 并同时返回修改前后的库存值
INSERT INTO inventory (sku, stock, updated_at)
VALUES ('A100', 50, clock_timestamp())
ON CONFLICT (sku) DO UPDATE
SET stock = inventory.stock + EXCLUDED.stock,
    updated_at = EXCLUDED.updated_at
RETURNING sku, OLD.stock AS before_stock, NEW.stock AS after_stock;
```

---

## 5. 执行计划黄金命令与调优红线 {#explain}

- **预估 vs 实测命令**：不执行仅看预估代价用 `EXPLAIN <sql>`（排查参数化通用计划用 PG 16+ `EXPLAIN (GENERIC_PLAN)`）；实测剖析用 `EXPLAIN (ANALYZE, BUFFERS, VERBOSE) <sql>`（**PG 18 起 `EXPLAIN ANALYZE` 默认自动开启 `BUFFERS`**）。
- **核心诊断信号**：
  1. 对比预估 `rows` 与 `actual rows * loops`：若相差一个数量级以上，优先检查多列相关性（`CREATE STATISTICS`）或过期统计信息（`ANALYZE table`）。
  2. 对比 `Index Cond` 与 `Rows Removed by Filter`：大量行在回表后才被 `Filter` 丢弃，说明复合索引缺列或顺序违反等值优先。
  3. 检查 `Buffers: shared hit` vs `read`（物理读）以及是否出现 `temp read/written` 或 `Sort Method: external merge Disk`（说明单算子超出了 `work_mem` 落盘溢写）。
- **安全红线**：`EXPLAIN ANALYZE` **会真实执行 `INSERT / UPDATE / DELETE`**，对写语句剖析必须包裹在事务中回滚；遇到百万次内表循环导致时钟调用本身拖慢实测时，加上 `TIMING OFF` 只测真实行数：

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS, TIMING ON)
DELETE FROM expired_sessions WHERE expires_at < now();
ROLLBACK;
```

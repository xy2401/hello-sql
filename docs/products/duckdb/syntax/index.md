# DuckDB 常用查询与调优语法

DuckDB 专为嵌入式列式分析（OLAP）设计，不仅全面兼容 PostgreSQL 风格表达式，还原生集成了 `QUALIFY`、`ASOF JOIN`、`GROUP BY ALL`、`IGNORE NULLS`、`MERGE ... RETURNING merge_action` 与嵌套列表高阶函数（跨库对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，实测向量化算子树见 [示例数据操作](../sample-data-ops)，也可在 [DuckDB-Wasm 实验台](/playground/duckdb) 直接在线运行）。

## 1. 筛选、升降序均 `NULLS LAST` 与列表三值语义 {#pagination}

- **独特的 `NULL` 默认排序（迁移高频差异点）**：与 PostgreSQL（`DESC` 时 `NULL` 置顶）和 MySQL（`ASC` 时 `NULL` 置顶）都不同，DuckDB 默认无论 **`ASC` 还是 `DESC` 均把 `NULL` 置于末尾（`NULLS LAST`）**！需要指定落点时显式写 `NULLS FIRST` / `NULLS LAST`。
- **大小写与安全相等**：默认比较区分大小写（不区分大小写用 `ILIKE`）；`NULL` 安全相等使用 `IS NOT DISTINCT FROM`。
- **标量 `IN (...)` vs 列表 `IN [...]` 的三值逻辑差异**：
  - 标准 SQL 元组 `1 IN (0, NULL)` 按三值逻辑返回 **`NULL`**；
  - DuckDB 原生列表包含运算 `1 IN [0, NULL]`（等价于 `list_contains([0, NULL], 1)`）返回布尔值 **`false`**！
- **分页**：支持 `LIMIT 20 OFFSET 40` 与复合行值比较 `(ts, id) < (?, ?)`。

```sql
-- 验证元组 IN 与列表 IN 的三值语义差异，以及空值安全比较
SELECT
  (1 IN (0, NULL)) AS sql_in_tuple,       -- 结果为 NULL
  (1 IN [0, NULL]) AS duckdb_in_list,     -- 结果为 false
  (NULL IS NOT DISTINCT FROM NULL) AS eq; -- 结果为 true
```

---

## 2. 条件聚合、HLL 去重与 `time_bucket` 分桶 {#aggregation}

- **极简分组与条件聚合**：支持 `GROUP BY ALL`（自动按 `SELECT` 中所有非聚合列分组）与标准 `FILTER (WHERE ...)`。
- **HyperLogLog 近似去重**：亿级高基数列上精确 `COUNT(DISTINCT col)` 会构建庞大哈希集；使用内置 **`approx_count_distinct(col)`**（基于 HLL，典型相对误差 1%–2%）可将内存开销降至常数级 KB。
- **时间/数值分桶与空桶补零**：内置 `time_bucket(INTERVAL '15 minutes', ts)`（支持偏移与时区）和 `width_bucket` / `histogram(col)`；空桶补零通过表值函数 `generate_series`（或 `range`）生成连续时间轴后 `LEFT JOIN`：

```sql
-- generate_series 生成连续刻度 + time_bucket + FILTER + approx_count_distinct
WITH spine AS (
  SELECT unnest(generate_series(
    TIMESTAMPTZ '2026-10-01 00:00:00Z',
    TIMESTAMPTZ '2026-10-01 05:45:00Z',
    INTERVAL '15 minutes'
  )) AS bucket
),
agg AS (
  SELECT
    time_bucket(INTERVAL '15 minutes', event_time) AS bucket,
    COUNT(*) AS total_events,
    COUNT(*) FILTER (WHERE latency_ms > 500) AS slow_events,
    approx_count_distinct(session_id) AS approx_sessions
  FROM telemetry
  WHERE event_time >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
    AND event_time <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
  GROUP BY ALL
)
SELECT
  spine.bucket,
  COALESCE(agg.total_events, 0) AS total_events,
  COALESCE(agg.slow_events, 0) AS slow_events,
  COALESCE(agg.approx_sessions, 0) AS approx_sessions
FROM spine
LEFT JOIN agg USING (bucket)
ORDER BY spine.bucket;
```

---

## 3. `ASOF JOIN`、`QUALIFY` 与窗口 `IGNORE NULLS` / `fill()` {#joins-window}

- **横向关联与时序 `ASOF JOIN`**：
  - 支持 `LEFT JOIN LATERAL (...) ON TRUE`（甚至可省略 `LATERAL` 关键字直接引用左表列）；注意**同表自连接必须显式为两侧指定不同表别名**，否则绑定器会报歧义错误。
  - 原生支持高频金融/物联网时序对齐 **`ASOF [LEFT] JOIN`**，一步查找每条事件发生时刻之前最近的一条基准记录。
- **`QUALIFY` 与 `DISTINCT ON`**：分组 Top-N 无需嵌套子查询，直接在 `WHERE` / `GROUP BY` 后写 **`QUALIFY ROW_NUMBER() OVER (...) <= 3`**；分组 Top-1 亦支持 `SELECT DISTINCT ON (category) ... ORDER BY category, score DESC`。
- **窗口 `IGNORE NULLS` 与线性插值 `fill()`**：`FIRST_VALUE` / `LAST_VALUE` / `LAG` / `LEAD` 原生支持 `IGNORE NULLS`，支持 `EXCLUDE` 帧排除，并提供原生窗口线性插值函数 **`fill(col) OVER (PARTITION BY ... ORDER BY ts)`**！

```sql
-- 1. ASOF LEFT JOIN：为每笔交易匹配成交瞬间或之前最新的一条汇率报价
SELECT t.trade_id, t.currency, t.trade_ts, t.amount, fx.rate
FROM trades AS t
ASOF LEFT JOIN fx_rates AS fx
  ON t.currency = fx.currency AND t.trade_ts >= fx.quote_ts;

-- 2. QUALIFY 一步求每个品类销量最高的前 3 款商品
SELECT category, sku, units_sold
FROM product_metrics
QUALIFY ROW_NUMBER() OVER (PARTITION BY category ORDER BY units_sold DESC, sku ASC) <= 3;

-- 3. 窗口前向填充（IGNORE NULLS）与原生线性插值（fill）
SELECT
  ts, raw_temp,
  LAST_VALUE(raw_temp IGNORE NULLS) OVER (
    ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS locf_temp,
  fill(raw_temp) OVER (ORDER BY ts) AS linear_temp
FROM weather_series;
```

---

## 4. 嵌套类型/JSON、`MERGE RETURNING merge_action` 与 FTS {#json-upsert-fts}

- **JSON 与原生 `LIST` / `STRUCT` 展开**：
  - JSON 路径提取支持 `doc->>'$.a'`；对原生强类型数组列（`STRUCT(...)[]`）执行保留空数组父行的展开写 `LEFT JOIN LATERAL UNNEST(items) AS u(item) ON TRUE`。
  - 对象数组同元素多条件匹配可直接用 Lambda 高阶函数 `list_any(items, lambda x: x.qty > 5 AND x.price < 100)`（或 `len(list_filter(items, lambda x: ...)) > 0`；注：DuckDB 2.0 起已弃用旧版单箭头 `x -> ...` 以免与 JSON 提取符 `->` 冲突），免展开、纯向量化执行。
- **幂等 Upsert 与 `MERGE ... RETURNING merge_action`**：
  - 有主键/唯一索引的表支持 `INSERT ... ON CONFLICT (k) DO UPDATE ... RETURNING *`；
  - 无主键约束的大宽表同样支持标准 **`MERGE INTO`**，且 DuckDB 1.4+ 支持 **`RETURNING merge_action, *`** 直接返回每行实际触发的是 `'INSERT'`、`'UPDATE'` 还是 `'DELETE'`！
- **模糊与全文检索**：内置向量化 `ILIKE`、`prefix()`、`contains()`、`regexp_matches()` 吞吐极高；基于 BM25 的全文倒排索引可通过官方 `fts` 扩展（`PRAGMA create_fts_index(...)`）构建。

```sql
-- 1. Lambda 高阶函数（DuckDB 2.0 lambda item: 语法）避免跨元素误匹配
SELECT order_id
FROM order_batches
WHERE len(list_filter(items, lambda item: item.qty > 5 AND item.unit_price < 100)) > 0;

-- 2. MERGE INTO 配合 RETURNING merge_action 审计本批同步的新增与更新明细
MERGE INTO dim_products AS tgt
USING staging_products AS src
ON tgt.sku = src.sku
WHEN MATCHED THEN
  UPDATE SET price = src.price, updated_at = current_timestamp
WHEN NOT MATCHED THEN
  INSERT (sku, title, price, updated_at) VALUES (src.sku, src.title, src.price, current_timestamp)
RETURNING merge_action, tgt.sku, tgt.price;
```

---

## 5. 执行计划黄金命令：`EXPLAIN ANALYZE` {#explain}

- **预估 vs 实测命令**：`EXPLAIN <sql>` 查看逻辑优化与物理算子树而不执行；**`EXPLAIN ANALYZE <sql>`** 真实运行查询并绘制带每个算子精确 CPU 累计耗时（秒）与实际流动行数（Rows）的树状剖析图（也可开启 `PRAGMA enable_profiling = 'json';` 输出结构化指标）。
- **核心诊断重点**：
  1. **列裁剪与下推（Projections & Filters Pushdown）**：观察最底层 `SEQ_SCAN` / `READ_PARQUET` 节点是否仅读取必要列、是否通过 Zonemap（行组 min/max 统计）跳过了无关 Row Groups。
  2. **Hash Join 构建侧顺序**：确认基数较小的一侧位于 `HASH_JOIN` 的 Build（右侧）分支，避免大表构建哈希表触发外部落盘（Out-of-Core Spilling）。

```sql
EXPLAIN ANALYZE
SELECT category, COUNT(*) AS cnt, AVG(price) AS avg_price
FROM dim_products
WHERE price >= 10
GROUP BY ALL;
```

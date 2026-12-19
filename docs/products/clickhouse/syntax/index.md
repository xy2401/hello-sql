# ClickHouse 常用查询与调优语法

ClickHouse 是面向海量数据的列式实时 OLAP 引擎，其稀疏主键索引、非事务异步合并、JOIN 内存构建方向与窗口/数组高阶函数与传统行存 OLTP 数据库有本质区别。本页结合 ClickHouse 24.8 LTS ～ 26.3 LTS 的关键演进整理高频写法与防 OOM 守则（容器实测结果与颗粒剪枝计划见 [示例数据操作](../sample-data-ops)，跨库对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)）。

## 1. 筛选、`Nullable` 掩码代价与游标分页 {#pagination}

- **`NULL` 排序与 `Nullable(T)` 存储代价**：
  - ClickHouse 默认无论 **`ASC` 还是 `DESC` 均将 `NULL` 排在最后**（完整顺序为 `普通值 → NaN → NULL`），支持显式 `NULLS FIRST` / `NULLS LAST`。
  - 默认列类型不允许存 `NULL`（用 `0` 或空串 `''` 表示空缺）；声明 `Nullable(T)` 会为每一行额外维护一个独立的 **`UInt8` 空值掩码子列**，且 `Nullable` 列不能直接带来同等压缩率，高吞吐日志/指标表建议优先采用约定哨兵值。
- **大小写与分页**：`=` 与 `LIKE` 严格区分大小写（不区分大小写用 `ILIKE`）；支持 `LIMIT 20 OFFSET 40` 及元组比较 `(ts, id) < (?, ?)`（查询条件务必包含 `ORDER BY` 稀疏主键前缀以剪枝 Granules）。

```sql
-- 命中 MergeTree 排序键前缀 (service, ts, trace_id) 的元组游标检索
SELECT trace_id, service, duration_ms, ts
FROM span_logs
WHERE service = 'payment'
  AND (ts, trace_id) < (toDateTime64('2026-10-01 12:00:00.000', 3, 'UTC'), '009f8a12')
ORDER BY ts DESC, trace_id DESC
LIMIT 20;
```

---

## 2. `-If` 组合子、`uniq` HLL 去重与 `WITH FILL` 插值 {#aggregation}

- **条件聚合组合子（Combinators）**：除兼容 SQL 标准 `FILTER (WHERE ...)` 外，ClickHouse 原生推荐零开销函数后缀组合子：**`countIf(cond)`**、**`sumIf(val, cond)`**、**`avgIf(val, cond)`**、**`quantilesIf(0.5, 0.99)(val, cond)`**。
- **高基数去重防 OOM 红线**：
  - 默认近似去重首选 **`uniq(col)`**（自适应插槽哈希，兼顾极高精度与低内存），或固定极小内存的 `uniqHLL12(col)` / `uniqCombined64(col)`。
  - **严禁在十亿级高基数列上随意跑精确 `uniqExact(col)` 或无界收集 `groupArray(col)`**，极易瞬间突破单查询内存上限（`max_memory_usage`）被引擎强杀！
- **分桶与原生 `WITH FILL ... INTERPOLATE` 空桶补零**：时间分桶用 `toStartOfInterval(ts, INTERVAL 15 MINUTE, 'Asia/Shanghai')`，数值分桶用 `intDiv(val, step) * step`；空桶补零无需手写 `LEFT JOIN` 时间维表，直接在 `ORDER BY` 后声明 **`WITH FILL`** 即可一键补齐并插值：

```sql
-- 单趟条件聚合 + HLL 去重 + 原生 WITH FILL 空桶补 0
SELECT
  toStartOfInterval(ts, INTERVAL 15 MINUTE, 'Asia/Shanghai') AS bucket,
  count() AS total_req,
  countIf(http_status >= 500) AS err_req,
  uniq(user_id) AS approx_uv
FROM edge_access_log
WHERE ts >= toDateTime('2026-10-01 00:00:00', 'Asia/Shanghai')
  AND ts <  toDateTime('2026-10-01 06:00:00', 'Asia/Shanghai')
GROUP BY bucket
ORDER BY bucket ASC
  WITH FILL
  FROM toDateTime('2026-10-01 00:00:00', 'Asia/Shanghai')
  TO   toDateTime('2026-10-01 06:00:00', 'Asia/Shanghai')
  STEP toIntervalMinute(15)
  INTERPOLATE (total_req AS 0, err_req AS 0, approx_uv AS 0);
```

---

## 3. JOIN 三大铁律、`ASOF JOIN` 与 `LIMIT n BY` {#joins-window}

- **ClickHouse JOIN 三大铁律**：
  1. **永远把大表放左侧、小表放 `JOIN` 右侧**：默认 Hash Join 算法会把**右表全量加载进内存构建哈希表**，把亿级事实表放右边会直接 OOM！
  2. **`join_use_nulls` 默认值为 `0`**：`LEFT JOIN` 未命中时，右表数值列默认填充 **`0`**、字符串列填充 **`''`**（而非 SQL `NULL`）；需要标准 `NULL` 语义须显式加 `SETTINGS join_use_nulls = 1`。
  3. **分布式表无自动 Shuffle Join**：跨分片 `Distributed` 表关联非同分布维表时，必须写 `GLOBAL LEFT JOIN`（或关联各节点本地 `Replicated` 字典/维表），否则每个分片都会独立拉取并重复扫右表产生读放大。
- **时序 `ASOF JOIN`、递归 CTE 与分组 Top-N**：
  - 原生支持 `ASOF [LEFT] JOIN` 最近邻时间戳关联；24.4+ 支持 `WITH RECURSIVE`。
  - **分组 Top-N 极简写法**：既支持 `QUALIFY ROW_NUMBER() OVER (...) <= 3`，更推荐零窗口包装的专有子句 **`ORDER BY revenue DESC LIMIT 3 BY category`**（支持 `lagInFrame` / `leadInFrame` 窗口偏移，不支持 `IGNORE NULLS`）。

```sql
-- 1. 大表在左、小维表在右 + LIMIT 3 BY 分组取各渠道销售额前 3 的商品
SELECT
  e.channel,
  e.sku,
  d.product_name,
  sum(e.amount) AS gmv
FROM fact_order_events AS e
LEFT JOIN dim_products_small AS d ON e.sku = d.sku
WHERE e.event_date = today()
GROUP BY e.channel, e.sku, d.product_name
ORDER BY gmv DESC, e.sku ASC
LIMIT 3 BY e.channel;
```

---

## 4. 列式 `JSON`、`ReplacingMergeTree` 去重与 26.2+ 倒排索引 {#json-upsert-fts}

- **新版列式 `JSON`（25.3+ 生产就绪）与数组匹配**：
  - 25.3+ 全新实现的 `JSON` 类型会将高频子路径自动拆分为独立强类型列式子列，可直接用 `payload.user.tier` 极速读取而免解析整段文本！
  - 数组展开保留空数组父行使用 **`LEFT ARRAY JOIN items`**（空数组父行在展开列中填默认值 `0` / `''`）；
  - 同元素多条件匹配无需展开，直接用向量化高阶函数 **`arrayExists((k, v) -> k = 'A' AND v <= 10, grades_k, grades_v)`** 或 Nested / Tuple 数组 `arrayExists(x -> x.1 = 'A' AND x.2 <= 10, grades)`。
- **幂等去重模式（无 OLTP 行级 `ON CONFLICT`）**：
  - 建表采用 **`ENGINE = ReplacingMergeTree(version_col, is_deleted_col) ORDER BY (tenant_id, doc_id)`**，追加写入新版本行，后台合并按 `ORDER BY` 键异步保留最大 `version_col`（**`ORDER BY` 排序键列绝对不可修改**，否则新旧键值不同永远无法合并！）。
  - 查询时需强一致去重有两种标准模式：小范围剪枝查询用 `SELECT ... FROM t FINAL WHERE ...`，大扫描聚合用单趟 **`argMax(status, version_col)`**。
- **26.2+ GA 倒排 `text` 索引与词项检索**：
  - ClickHouse **26.2+ 全新倒排 `text` 索引已正式 GA**（推荐替代逐步弃用的 `ngrambf_v1` / `tokenbf_v1` 布隆跳数索引），配合 **`hasAllTokens(message, 'timeout gateway')`** 或 `hasAnyTokens` 做高精度颗粒剪枝；注意 `NOT ILIKE` 等否定条件不走跳数索引。

```sql
-- 1. ReplacingMergeTree 单趟 argMax 查询最新状态（无需阻塞等待后台 Merge）
SELECT
  doc_id,
  argMax(status, ver) AS latest_status,
  max(ver) AS latest_ver
FROM doc_changelog
WHERE tenant_id = 101
GROUP BY doc_id
HAVING argMax(is_deleted, ver) = 0;

-- 2. ClickHouse 26.2+ GA 倒排 text 索引定义与词项过滤
CREATE TABLE app_logs (
  ts DateTime,
  service LowCardinality(String),
  message String,
  INDEX idx_msg_text message TYPE text(tokenizer = 'default')
) ENGINE = MergeTree ORDER BY (service, ts);

SELECT ts, message
FROM app_logs
WHERE service = 'auth' AND hasAllTokens(message, 'invalid token');
```

---

## 5. 执行计划黄金命令与 25.9+ 剪枝核验 {#explain}

- **静态索引剪枝核验**：使用 **`EXPLAIN PLAN indexes = 1 <sql>`** 查看主键（`PrimaryKey`）与二级跳数/倒排索引（`Skip`）分别把 `Parts` 与 **`Granules`（默认每颗粒 8,192 行）** 从多少裁剪到了多少；查并行线程拓扑用 `EXPLAIN PIPELINE <sql>`。
  - **ClickHouse ≥25.9 实测注意**：新版默认开启了查询条件缓存与读取期延迟跳数索引评估，若单独跑 `EXPLAIN PLAN indexes = 1` 核对静态跳数索引剪枝率，**必须在句末加上 `SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0`** 才能看到完整的静态索引裁剪统计！
- **真实运行剖析与 `system.query_log`**：单次算子级实测用 `EXPLAIN ANALYZE <sql>`；线上压测与生产排障首选直接聚合 `system.query_log`（按 `normalized_query_hash` 查看真实 `read_rows`、`read_bytes`、`memory_usage` 与 P95/P99 耗时）：

```sql
-- 1. 精确核对主键与二级索引的 Granules（8192 行/颗粒）裁剪比例
EXPLAIN PLAN indexes = 1
SELECT count()
FROM app_logs
WHERE service = 'auth' AND hasAllTokens(message, 'invalid token')
SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0;

-- 2. 从 system.query_log 排查近 1 小时内存峰值或扫描行数最高的慢查询指纹
SELECT
  normalized_query_hash,
  any(query) AS sample_query,
  count() AS exec_cnt,
  quantile(0.95)(query_duration_ms) AS p95_ms,
  max(memory_usage) AS peak_mem_bytes,
  sum(read_rows) AS total_read_rows
FROM system.query_log
WHERE type = 'QueryFinish' AND event_time >= now() - INTERVAL 1 HOUR
GROUP BY normalized_query_hash
ORDER BY p95_ms DESC
LIMIT 10;
```

# 聚合、分桶、关联与窗口函数

本页整理 ClickHouse 在高吞吐统计聚合、防 OOM 去重、原生 `WITH FILL` 补零、分布式 JOIN 内存控制以及 `LIMIT n BY` 分组 Top-N 中的高频写法与铁律。

## 1. `-If` 组合子、`uniq` HLL 去重与 `WITH FILL` 插值 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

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

## 2. JOIN 三大铁律、`ASOF JOIN` 与递归 CTE {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **ClickHouse JOIN 三大铁律**：
  1. **永远把大表放左侧、小表放 `JOIN` 右侧**：默认 Hash Join 算法会把**右表全量加载进内存构建哈希表**，把亿级事实表放右边会直接 OOM！
  2. **`join_use_nulls` 默认值为 `0`**：`LEFT JOIN` 未命中时，右表数值列默认填充 **`0`**、字符串列填充 **`''`**（而非 SQL `NULL`）；需要标准 `NULL` 语义须显式加 `SETTINGS join_use_nulls = 1`。
  3. **分布式表无自动 Shuffle Join**：跨分片 `Distributed` 表关联非同分布维表时，必须写 `GLOBAL LEFT JOIN`（或关联各节点本地 `Replicated` 字典/维表），否则每个分片都会独立拉取并重复扫右表产生读放大。
- **时序 `ASOF JOIN` 与递归 CTE**：原生支持 `ASOF [LEFT] JOIN` 最近邻时间戳关联；24.4+ 支持标准 `WITH RECURSIVE`。

```sql
-- ASOF LEFT JOIN：大表交易流在左、小表汇率在右，按最近邻时间对齐
SELECT t.trade_id, t.currency, t.trade_ts, fx.rate
FROM fact_trades AS t
ASOF LEFT JOIN dim_fx_rates AS fx
  ON t.currency = fx.currency AND t.trade_ts >= fx.quote_ts;
```

---

## 3. `LIMIT n BY` 分组 Top-N 与窗口函数 {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **分组 Top-N 极简写法**：既支持 `QUALIFY ROW_NUMBER() OVER (...) <= 3`，更推荐零窗口包装的专有子句 **`ORDER BY revenue DESC LIMIT 3 BY category`**。
- **窗口偏移函数**：支持标准 `ROW_NUMBER()`、`RANK()` 及 `lagInFrame` / `leadInFrame` 窗口偏移（注意暂不支持 `IGNORE NULLS`）。

```sql
-- 大表在左、小维表在右 + LIMIT 3 BY 分组取各渠道销售额前 3 的商品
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

# 窗口函数、帧陷阱与分组 Top-N

窗口函数允许在**不折叠明细行**的前提下计算分组排名、累计值与移动均值，但在分组 Top-N 简写语法、窗口帧默认边界以及空值跳过（`IGNORE NULLS`）上，各引擎支持度分化明显。

## 1. 分组 Top-N 的五大写法流派

- **`QUALIFY` 一步过滤（最简洁）**：[DuckDB](/products/duckdb/syntax/#joins-window)、[ClickHouse](/products/clickhouse/syntax/#joins-window)、[Oracle 26ai+](/products/oracle/syntax/#joins-window) 支持直接在 `SELECT` 后写 `QUALIFY ROW_NUMBER() OVER (...) <= 3`，无需再包一层派生表。
- **`LIMIT n BY col`（ClickHouse 专有极简）**：按指定列分组取前 `n` 条，注意与外层总 `LIMIT m` 的先后作用顺序。
- **分组 Top-1 专属加速**：
  - **PostgreSQL / DuckDB**：`SELECT DISTINCT ON (grp) ... ORDER BY grp, ts DESC`。
  - **TimescaleDB**：在 `(device_id, ts DESC)` B-tree 索引上执行 `DISTINCT ON (device_id)` 可触发 **SkipScan** 跳块定位，实测可获得 **≥26×** 加速。
  - **Oracle**：`MAX(val) KEEP (DENSE_RANK FIRST ORDER BY ts DESC)` 取组内最新值无需子查询。
- **经典派生表 + `ROW_NUMBER()`**：[MySQL 8.4 / MariaDB](/products/mysql/syntax/#joins-window)、[SQLite](/products/sqlite/syntax/#joins-window)、[SQL Server](/products/mssqlserver/syntax/#joins-window)（小基数父表亦可配 `CROSS APPLY (SELECT TOP (3) ...)`）。
- **文档与搜索引擎**：[MongoDB](/products/mongodb/syntax/aggregation#window) 分组 Top-N 首选 `$group` + `$topN`（不保留其余行、内存更省），复杂滑动窗口再用 `$setWindowFields`；[Elasticsearch](/products/elasticsearch/syntax/#joins-window) 用 `terms` 嵌套 `top_hits`（默认每桶 3 条，不支持直接用于外层桶排序），顶层去重 Top-1 改用字段折叠 `collapse`。

---

## 2. 窗口帧类型与默认帧陷阱

::: warning `LAST_VALUE` 默认帧经典陷阱
在标准 SQL（PostgreSQL、MySQL、SQLite、Oracle、SQL Server 等）中，只要窗口声明了 `ORDER BY` 且未显式指定帧范围，默认窗口帧为：
`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`

这意味着直接调用 `LAST_VALUE(col) OVER (PARTITION BY grp ORDER BY ts)` 只会取到**当前行**（而非分区最后一行）！必须显式声明 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`。
:::

各引擎窗口帧能力差异：
- **完整支持 `ROWS` / `RANGE INTERVAL` / `GROUPS` / `EXCLUDE`**：PostgreSQL、TimescaleDB、DuckDB、SQLite（不支持 `RANGE INTERVAL` 日期类型）、ClickHouse（另提供 `lagInFrame` / `leadInFrame`）。
- **受限支持**：MySQL / MariaDB 仅支持 `ROWS` 与 `RANGE`（无 `GROUPS`）；**SQL Server 的 `RANGE` 仅限 `UNBOUNDED` 与 `CURRENT ROW`**，不支持数值/时间偏移，滑动时间窗须先按时间分桶或自连接聚合。
- **MongoDB `$setWindowFields`**：支持 `documents`（行偏移）与 `range`（数值/时间偏移），但**不保证最终文档输出顺序**，展示前务必在下游显式追加 `$sort`。

---

## 3. `IGNORE NULLS` 与前向填充（LOCF）

- **原生支持 `IGNORE NULLS`**：Oracle、DuckDB（另提供线性插值窗口函数 `fill()`）、SQL Server（2022+ 支持 `FIRST_VALUE` / `LAST_VALUE` / `LEAD` / `LAG`）、PostgreSQL（**PG19+ 原生支持**）。
- **MongoDB / 时序与搜索替代**：MongoDB `$setWindowFields` 原生支持 `$locf` 与 `$linearFill`（5.2+/5.3+）；TimescaleDB 聚合采样可用 `locf()`；Elasticsearch 管道聚合（`derivative` / `moving_fn`）通过 `gap_policy: "skip" | "insert_zeros"` 控制。
- **无 `IGNORE NULLS` 的通用模拟方案**：PostgreSQL ≤18、MySQL、MariaDB、SQLite 可用「非空累计计数分段 + 窗口 `MAX`」两步模拟前向填充（ClickHouse 亦可用 `anyLast` 或数组函数）。

::: code-group
```sql [DuckDB / ClickHouse / Oracle 26ai+ (QUALIFY)]
SELECT category, product_id, revenue
FROM sales_summary
QUALIFY ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, product_id ASC) <= 3;
```

```sql [ClickHouse (LIMIT n BY)]
SELECT category, product_id, revenue
FROM sales_summary
ORDER BY revenue DESC, product_id ASC
LIMIT 3 BY category;
```

```sql [PostgreSQL ≤18 (模拟 IGNORE NULLS / LOCF)]
WITH grp AS (
  SELECT
    ts, raw_val,
    COUNT(raw_val) OVER (ORDER BY ts ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS seg_id
  FROM sensor_stream
)
SELECT
  ts, raw_val,
  MAX(raw_val) OVER (PARTITION BY seg_id) AS filled_val
FROM grp
ORDER BY ts;
```

```javascript [MongoDB ($group + $topN)]
db.sales.aggregate([
  {
    $group: {
      _id: '$category',
      top3: {
        $topN: {
          n: 3,
          sortBy: { revenue: -1, product_id: 1 },
          output: { product_id: '$product_id', revenue: '$revenue' }
        }
      }
    }
  }
]);
```
:::

## 延伸阅读
- 各库专章：[PostgreSQL](/products/postgresql/syntax/#joins-window) · [MySQL](/products/mysql/syntax/#joins-window) · [SQLite](/products/sqlite/syntax/#joins-window) · [DuckDB](/products/duckdb/syntax/#joins-window) · [SQL Server](/products/mssqlserver/syntax/#joins-window) · [Oracle](/products/oracle/syntax/#joins-window) · [ClickHouse](/products/clickhouse/syntax/#joins-window) · [TimescaleDB](/products/timescaledb/syntax/#joins-window) · [MongoDB 窗口与 `$topN`](/products/mongodb/syntax/aggregation#window) · [Elasticsearch](/products/elasticsearch/syntax/#joins-window)

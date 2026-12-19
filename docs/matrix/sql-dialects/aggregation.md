# 聚合分组、近似去重与区间分桶

高吞吐分析除了常规的离散 `GROUP BY` 外，核心需要解决三件事：**单趟扫描完成多条件计数**、**高基数列的低内存近似去重（HyperLogLog）**，以及**连续时间/数值分桶后的空桶补零与插值（Gap-Filling）**。

## 1. 单趟条件聚合

在一趟扫描内同时统计多个维度的指标，避免多次扫表或自连接：

- **SQL:2003 标准 `FILTER (WHERE ...)`**：[PostgreSQL](/products/postgresql/syntax/analytics#aggregation)（9.4+）、[TimescaleDB](/products/timescaledb/syntax/analytics#aggregation)、[SQLite](/products/sqlite/syntax/analytics#aggregation)（3.30+）、[DuckDB](/products/duckdb/syntax/analytics#aggregation)、[ClickHouse](/products/clickhouse/syntax/analytics#aggregation)、[Oracle](/products/oracle/syntax/analytics#aggregation)（23.26.1+ 支持，但子句内不支持子查询）。
- **列式专用条件聚合函数**：ClickHouse 惯用 `countIf(cond)`、`sumIf(v, cond)`、`avgIf(v, cond)`。
- **经典 `CASE WHEN` 兼容写法**：[MySQL 8.4 / MariaDB](/products/mysql/syntax/analytics#aggregation) 与 [SQL Server](/products/mssqlserver/syntax/analytics#aggregation) 均不支持 `FILTER`，统一写 `SUM(CASE WHEN cond THEN 1 ELSE 0 END)`。
- **文档与搜索引擎**：[MongoDB](/products/mongodb/syntax/analytics#group) 在 `$group` 内写 `$sum: { $cond: [cond, 1, 0] }`；[Elasticsearch](/products/elasticsearch/syntax/analytics#aggregation) 使用 `filter` / `filters` 桶聚合。

---

## 2. 高基数近似去重（HyperLogLog）

在千万/亿级高基数列（如 UV、设备 ID）上执行精确 `COUNT(DISTINCT)` 极易耗尽内存，多数分析与时序引擎提供 HLL 近似去重：

- **ClickHouse**：`uniq`（默认自适应）、`uniqHLL12`、`uniqCombined`；高基数列慎用 `uniqExact` 与 `groupArray`，极易触发单查询 OOM。
- **DuckDB / SQL Server / Oracle**：均内置 `APPROX_COUNT_DISTINCT(col)`（DuckDB 典型误差 1%–2%；SQL Server 2019+ 原生支持；Oracle 另提供 `APPROX_COUNT_DISTINCT_DETAIL` 支持物化预聚合卷起）。
- **TimescaleDB / PostgreSQL**：PostgreSQL 需安装 `postgresql-hll` 扩展；TimescaleDB Toolkit 原生提供 `hyperloglog(32768, val)` 并支持 `rollup()` 跨时间粒度二次卷起。
- **Elasticsearch / OpenSearch**：`cardinality` 聚合基于 HLL++，默认 `precision_threshold: 3000`（上限 `40000`，内存约 `c * 8 B`）。
- **无内置 HLL 的引擎**：MySQL、MariaDB、SQLite 仅提供精确 `COUNT(DISTINCT)`；MongoDB 在大集合上使用 `$addToSet` 极易突破单阶段 100MB 内存上限，通常需借助业务预聚合或外部 OLAP。

---

## 3. 离散分组 vs 连续区间分桶与空桶补零

`GROUP BY` / `$group` 负责将**相同离散值**归类；而直方图、价格分档或时间曲线图需要将**连续数值或时间戳**切分为区间（Bucket），并处理没有数据时“空桶缺失”的问题。

### 数值分桶写法对比
- **原生等宽/自定义分桶**：PostgreSQL / TimescaleDB `width_bucket(val, min, max, n)`（也支持传入边界数组）、Oracle `WIDTH_BUCKET()`、DuckDB `width_bucket` / `histogram(val)`、MongoDB `$bucket`（自定义左闭右开边界）与 `$bucketAuto`（等频自动分桶）、Elasticsearch `histogram` / `range` 聚合。
- **算术取整与 `CASE WHEN`**：ClickHouse `intDiv(val, step) * step`；MySQL、SQLite、SQL Server 常用 `FLOOR(val / step) * step` 或 `CASE WHEN`。

### 时间分桶与空桶补零流派
- **原生一步分桶 + 补零/插值**：
  - **ClickHouse**：`toStartOfInterval(ts, INTERVAL 15 MINUTE, tz)` + `ORDER BY bucket WITH FILL FROM ... TO ... STEP ... INTERPOLATE (...)`。
  - **TimescaleDB**：`time_bucket_gapfill('15 min', ts)` + `locf()`（前向填充）/ `interpolate()`（线性插值）。
  - **MongoDB 5.3+**：`$dateTrunc` 分组 → `$densify` 补齐缺失刻度 → `$fill` 补零或前向填充。
  - **Elasticsearch**：`date_histogram`（支持 `calendar_interval` / `fixed_interval`），配合 `min_doc_count: 0` 与 `extended_bounds`。
- **序列生成 + `LEFT JOIN` 补零**：
  - **PostgreSQL / DuckDB**：`date_bin('15 min', ts, origin)`（或 DuckDB `time_bucket`）+ `generate_series(...)` `LEFT JOIN`。
  - **SQL Server**：`DATE_BUCKET(MINUTE, 15, ts)`（2022+）+ `GENERATE_SERIES`（2022+）或递归 CTE `LEFT JOIN`。
  - **MySQL / SQLite / Oracle**：时间戳取整或 `TRUNC`/`strftime` 分桶，配合 `WITH RECURSIVE`（Oracle 用 `CONNECT BY LEVEL <= N`）生成时间轴后 `LEFT JOIN`。

::: code-group
```sql [ClickHouse (WITH FILL)]
SELECT
  toStartOfInterval(ts, INTERVAL 15 MINUTE, 'Asia/Shanghai') AS bucket,
  countIf(status >= 500) AS err_cnt,
  uniq(user_id) AS approx_uv
FROM access_log
WHERE ts >= toDateTime('2026-10-01 00:00:00', 'Asia/Shanghai')
  AND ts <  toDateTime('2026-10-01 06:00:00', 'Asia/Shanghai')
GROUP BY bucket
ORDER BY bucket ASC
  WITH FILL
  FROM toDateTime('2026-10-01 00:00:00', 'Asia/Shanghai')
  TO   toDateTime('2026-10-01 06:00:00', 'Asia/Shanghai')
  STEP INTERVAL 15 MINUTE
  INTERPOLATE (err_cnt AS 0);
```

```sql [TimescaleDB (gapfill)]
-- WHERE 必须提供明确的时间上下界
SELECT
  time_bucket_gapfill('15 min', ts) AS bucket,
  COALESCE(COUNT(*), 0) AS sample_cnt,
  locf(AVG(cpu_usage)) AS cpu_locf,
  interpolate(AVG(temp_c)) AS temp_linear
FROM device_metrics
WHERE ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
GROUP BY bucket
ORDER BY bucket;
```

```sql [PostgreSQL (date_bin + generate_series)]
WITH series AS (
  SELECT generate_series(
    TIMESTAMPTZ '2026-10-01 00:00:00Z',
    TIMESTAMPTZ '2026-10-01 05:45:00Z',
    INTERVAL '15 min'
  ) AS bucket
),
agg AS (
  SELECT
    date_bin('15 min', ts, TIMESTAMPTZ '2026-10-01 00:00:00Z') AS bucket,
    COUNT(*) FILTER (WHERE status >= 500) AS err_cnt
  FROM access_log
  WHERE ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
    AND ts <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
  GROUP BY 1
)
SELECT s.bucket, COALESCE(a.err_cnt, 0) AS err_cnt
FROM series AS s
LEFT JOIN agg AS a USING (bucket)
ORDER BY s.bucket;
```

```javascript [MongoDB ($dateTrunc + $densify + $fill)]
db.metrics.aggregate([
  { $match: { ts: { $gte: ISODate('2026-10-01T00:00:00Z'), $lt: ISODate('2026-10-01T06:00:00Z') } } },
  {
    $group: {
      _id: { $dateTrunc: { date: '$ts', unit: 'minute', binSize: 15 } },
      reqCount: { $sum: 1 },
      avgLatency: { $avg: '$latencyMs' }
    }
  },
  {
    $densify: {
      field: '_id',
      range: {
        step: 15, unit: 'minute',
        bounds: [ISODate('2026-10-01T00:00:00Z'), ISODate('2026-10-01T06:00:00Z')]
      }
    }
  },
  {
    $fill: {
      sortBy: { _id: 1 },
      output: { reqCount: { value: 0 }, avgLatency: { method: 'locf' } }
    }
  }
]);
```

```json [Elasticsearch (date_histogram)]
{
  "size": 0,
  "query": {
    "range": { "ts": { "gte": "2026-10-01T00:00:00Z", "lt": "2026-10-01T06:00:00Z" } }
  },
  "aggs": {
    "by_15m": {
      "date_histogram": {
        "field": "ts",
        "fixed_interval": "15m",
        "min_doc_count": 0,
        "extended_bounds": {
          "min": "2026-10-01T00:00:00Z",
          "max": "2026-10-01T05:45:00Z"
        }
      }
    }
  }
}
```
:::

::: warning 分桶与补零高频踩坑
- **PostgreSQL `date_bin`**：步长不支持 `month`、`year` 等变长日历单位（日历截断应改用 `date_trunc`）。
- **SQL Server `DATE_BUCKET`**：默认对齐原点为 `1900-01-01 00:00:00`，直接传入字符串字面量会报类型错，必须显式 `CAST`。
- **MongoDB `$bucket` 与 `$densify`**：`$bucket` 缺少 `default` 遇越界值直接报错；`$densify` 默认最多生成 50 万条记录；`$fill` 的 `linear` 仅限单一且无重复值的排序键。
- **Elasticsearch `extended_bounds`**：既不改变桶对齐原点（须用 `offset`），也不裁剪超界文档（须配合外层 `range` 或 `hard_bounds`）。
:::

## 各库专章

<div class="db-chapter-links">
  <a href="/products/postgresql/syntax/analytics#aggregation"><DatabaseLogo id="postgresql" :size="20" /><span>PostgreSQL</span></a>
  <a href="/products/mysql/syntax/analytics#aggregation"><DatabaseLogo id="mysql" :size="20" /><span>MySQL</span></a>
  <a href="/products/mariadb/syntax/analytics#aggregation"><DatabaseLogo id="mariadb" :size="20" /><span>MariaDB</span></a>
  <a href="/products/sqlite/syntax/analytics#aggregation"><DatabaseLogo id="sqlite" :size="20" /><span>SQLite</span></a>
  <a href="/products/duckdb/syntax/analytics#aggregation"><DatabaseLogo id="duckdb" :size="20" /><span>DuckDB</span></a>
  <a href="/products/mssqlserver/syntax/analytics#aggregation"><DatabaseLogo id="sql-server" :size="20" /><span>SQL Server</span></a>
  <a href="/products/oracle/syntax/analytics#aggregation"><DatabaseLogo id="oracle" :size="20" /><span>Oracle</span></a>
  <a href="/products/clickhouse/syntax/analytics#aggregation"><DatabaseLogo id="clickhouse" :size="20" /><span>ClickHouse</span></a>
  <a href="/products/timescaledb/syntax/analytics#aggregation"><DatabaseLogo id="timescaledb" :size="20" /><span>TimescaleDB</span></a>
  <a href="/products/mongodb/syntax/analytics#bucket"><DatabaseLogo id="mongodb" :size="20" /><span>MongoDB 分桶专节</span></a>
  <a href="/products/elasticsearch/syntax/analytics#aggregation"><DatabaseLogo id="elasticsearch" :size="20" /><span>Elasticsearch</span></a>
</div>

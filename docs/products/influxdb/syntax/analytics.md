# 窗口聚合、Pivot 与分组 Top-N

Flux 以分表流（Stream of Tables）执行窗口降采样、空桶插值与多指标对齐；能否触发存储层下推（Pushdown）与避免冗余双流 `join()` 是决定查询延迟的关键。算子耗时剖析见 [执行计划与 Profiler 剖析](./explain)。

## 1. `aggregateWindow` 空桶补零、`fill(usePrevious: true)` 与下推聚合 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)：

- **下推友好聚合（Pushdown Optimization）**：`from |> range |> filter` 之后直接接单一基础聚合（`count`、`sum`、`mean`、`min`、`max`）可下推至存储层 RPC 直接扫描 TSM 块摘要，避免把百万原始点传给 Flux 计算引擎。
- **空桶生成与插值（`createEmpty: true` + `fill`）**：
  - **`aggregateWindow(every: 15m, fn: count, createEmpty: true)`**：当某个 15 分钟窗口内无任何上报点时，`count` 会为该空桶输出 `0`，而 `mean`/`max` 会输出 `_value: null`；
  - 紧接 `|> fill(value: 0.0)` 可统一补零，紧接 **`|> fill(usePrevious: true)`** 即可实现时序**前向填充（LOCF）**！

```javascript
from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "rack_sensor" and r.device == "dev-01" and r._field == "temp_c")
  |> aggregateWindow(every: 15m, fn: mean, createEmpty: true)
  |> fill(usePrevious: true)
```

### 时间窗口与滑动均值 {#moving-average}

[滑动均值案例](../sample-data-ops?example=06-moving-average-and-spread) 先按 15 分钟窗口求均值，再调用 `timedMovingAverage(every: 15m, period: 30m)`。读取结果时区分两个时间长度，输出步长为 15 分钟，每次计算回看 30 分钟。

---

## 2. `pivot` 行列对齐（优过双流 `join`） {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)：

- **同 Measurement 多 Field 关联严禁用 `join()`**：
  - InfluxDB 将同一条 Line Protocol 中的多个 Field（如 `temp_c=23.5,power_w=410.0`）拆成独立的逻辑单指标表。
  - 若要将它们拼成宽表一行计算功率效率，**不要写两路 `from()` 再 `join()`**（开销翻倍），直接使用 **`schema.fieldsAsCols()`**（底层封装 `pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")`）单趟完成宽表旋转！

```javascript
import "influxdata/influxdb/schema"

from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "rack_sensor" and (r._field == "temp_c" or r._field == "power_w"))
  |> schema.fieldsAsCols()
  |> map(fn: (r) => ({ r with efficiency: r.power_w / r.temp_c }))
```

---

## 3. 按维度分表与分组 Top-N {#window}

Flux 天然按 Group Key 划分分区子表，分组取峰值 Top-N 无需显式窗口排序（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）：

- 保持按目标维度分组（如 `group(columns: ["region"])`），直接调用 **`|> top(n: 2, columns: ["_value"])`** 即可在每个分区子表内独立提取峰值前 2 个点：

```javascript
from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "api_metrics" and r._field == "latency_ms")
  |> group(columns: ["region"])
  |> top(n: 2, columns: ["_value"])
```

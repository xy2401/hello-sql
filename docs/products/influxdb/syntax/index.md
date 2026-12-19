# InfluxDB (Flux & TSM) 常用查询与调优语法

InfluxDB 2.7 是面向指标监控、物联网遥测与事件观测的时序数据库（存储层基于 TSM 时间结构合并树与 TSI 倒排时间序列索引，原生函数式数据流查询语言为 **Flux**，3.x 系列演进至基于 Apache Arrow / DataFusion 的 SQL 与 InfluxQL）。本页汇总 InfluxDB 2.7 在 Tag vs Field 建模红线、时间范围剪枝、`aggregateWindow` 空桶补齐与前向填充、分组 Top-N、幂等覆盖写入及 `profiler` 算子耗时剖析中的核心准则（容器实测结果与算子剖析见 [示例数据操作](../sample-data-ops)）。

## 1. Tag vs Field 高基数红线、`range` 时间剪枝与流式切片 {#pagination}

- **高基数（High Cardinality）建模第一铁律**：
  - **Tag（标签）**：始终以字符串存储并自动进入 TSI 倒排索引（如 `region`、`service`、`status_class`），适合等值与集合过滤，但**严禁将 `request_id`、`trace_id`、`ip`、高精度浮点数或无界用户 ID 放入 Tag**——这会导致 Series Key 组合爆炸（Series Cardinality Runaway），打爆 TSI 内存！
  - **Field（字段）**：存放数值/布尔/高基数字符串指标（如 `latency_ms`、`power_w`），按时间戳列式压缩在 TSM 块中，不建倒排索引。
- **`range()` 必须紧跟 `from()` 之后**：没有 `range(start: ..., stop: ...)` 的 Flux 管道无法裁剪 TSM 分片文件（InfluxDB 甚至会在语法层直接拒绝无 `range` 的 `from` 流）。
- **流内分页与空值过滤**：使用 `exists r._value` 过滤空值；注意 Flux 数据流默认**按 Series 分表（Group Key Tables）**组织，跨 Series 全局排序分页必须先调用 `group()` 合并为单表后再执行 `sort(...) |> limit(n: 10, offset: 20)`：

```javascript
from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "api_metrics" and r._field == "latency_ms")
  |> filter(fn: (r) => r.region == "cn-east" and exists r._value)
  |> group()
  |> sort(columns: ["_time"], desc: true)
  |> limit(n: 6, offset: 0)
```

---

## 2. `aggregateWindow` 空桶补零、`fill(usePrevious: true)` 与分位数 {#aggregation}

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

---

## 3. `pivot` 行列对齐（优过双流 `join`）与分组 Top-N {#joins-window}

- **同 Measurement 多 Field 关联严禁用 `join()`**：
  - InfluxDB 将同一条 Line Protocol 中的多个 Field（如 `temp_c=23.5,power_w=410.0`）拆成独立的逻辑单指标表。若要将它们拼成宽表一行计算功率效率，**不要写两路 `from()` 再 `join()`**（开销翻倍），直接使用 **`schema.fieldsAsCols()`**（底层封装 `pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")`）单趟完成宽表旋转！
- **分组 Top-N**：保持按维度分组（如 `group(columns: ["region"])`），直接调用 `|> top(n: 2, columns: ["_value"])` 即可在每个分区子表内独立提取峰值前 2 个点。

---

## 4. Line Protocol 幂等覆盖规则与正则过滤避坑 {#json-upsert-fts}

- **天然幂等唯一键（Series Key + Timestamp）**：
  - 在 InfluxDB 中，**`(Bucket, Measurement, 排序后的全体 Tag 键值对, Field 名, 精确到纳秒的 Timestamp)`** 构成天然唯一主键！重复写入相同主键的点位，新 Field 值会在 TSM Compaction 时自动幂等覆盖旧值（无需额外 `UPSERT` 语法）。
  - **经典踩坑**：若业务本意是追加两条不同的订单事件，却用了相同秒级时间戳与相同 Tag 集，后一条会静默覆盖前一条！事件流若存在同毫秒并发，需附加区分槽位的低基数 Tag 或递增纳秒偏移。
- **正则过滤红线**：`r.host =~ /^web-prod-/` 左前缀正则尚可利用 TSI 词典剪枝，而在高基数 Field `_value` 上执行正则属于纯 CPU 逐点硬扫，切勿替代全文日志引擎。

---

## 5. 执行计划剖析黄金命令：`import "profiler"` {#explain}

- **开启算子级性能剖析**：在 Flux 脚本顶部导入 `import "profiler"` 并设置 **`option profiler.enabledProfilers = ["query", "operator"]`**。执行后响应除了返回业务结果表外，还会额外附带两张系统剖析表：
  1. **`_measurement == "profiler/query"`**：记录 `TotalDuration`、`CompileDuration`、`ExecuteDuration`、`MaxAllocated`（内存分配峰值字节数）及 `flux/query-plan` 拓扑图；
  2. **`_measurement == "profiler/operator"`**：逐个算子列出 `Type`（如 `*universe.filterTransformation`、`*influxdb.readFilterSource`）、调用 `Count`、`MinDuration`、`MaxDuration` 与 `SumDuration`（纳秒）——若发现 `readFilterSource` 耗时极短而 `filterTransformation` 耗时极高，说明过滤条件未能下推至存储引擎！

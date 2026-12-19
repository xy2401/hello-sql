# 常用查询（Flux）

InfluxDB 2.7 采用 TSM（时间结构合并树）与 TSI（倒排时间序列索引），通过函数式数据流语言 **Flux**（管道符 `|>`）执行时序过滤与切片。本页聚焦只读查询（R）的建模红线、时间剪枝、流内分页与正则避坑；写入与幂等覆盖见 [写入、覆盖与删除](./writes)，窗口聚合与宽表旋转见 [窗口聚合、Pivot 与分组 Top-N](./analytics)。

## 1. Tag vs Field 高基数红线、`range` 时间剪枝与流式切片 {#pagination}

- **高基数（High Cardinality）建模第一铁律**：
  - **Tag（标签）**：始终以字符串存储并自动进入 TSI 倒排索引（如 `region`、`service`、`status_class`），适合等值与集合过滤，但**严禁将 `request_id`、`trace_id`、`ip`、高精度浮点数或无界用户 ID 放入 Tag**——这会导致 Series Key 组合爆炸（Series Cardinality Runaway），打爆 TSI 内存！
  - **Field（字段）**：存放数值/布尔/高基数字符串指标（如 `latency_ms`、`power_w`），按时间戳列式压缩在 TSM 块中，不建倒排索引。
- **`range()` 必须紧跟 `from()` 之后**：没有 `range(start: ..., stop: ...)` 的 Flux 管道无法裁剪 TSM 分片文件（InfluxDB 甚至会在语法层直接拒绝无 `range` 的 `from` 流）。
- **流内分页与空值过滤**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：使用 `exists r._value` 过滤空值；注意 Flux 数据流默认**按 Series 分表（Group Key Tables）**组织，跨 Series 全局排序分页必须先调用 `group()` 合并为单表后再执行 `sort(...) |> limit(n: 10, offset: 20)`：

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

## 2. 扁平模型边界与集合过滤 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)：

- **无原生嵌套 JSON / 数组字段**：InfluxDB 的时序数据模型是严格扁平的 `(Measurement, Tags, Fields, Timestamp)`，不支持嵌套对象或数组列。设计时应把低基数检索维度拆为独立 Tag，把数值指标拆为独立 Field，避免把 JSON 整串塞进单个 Field 后在查询期解析。
- **多值集合过滤**：在 Flux 中筛选 Tag 命中多个候选值可使用 `contains(value: ..., set: [...])`：

```javascript
from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "api_metrics" and contains(value: r.region, set: ["cn-east", "cn-north"]))
```

---

## 3. 正则过滤红线 {#text}

跨库选型见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)：

- **左前缀 Tag 正则可剪枝**：在已建 TSI 索引的 Tag 上使用左锚定前缀正则（如 `r.host =~ /^web-prod-/`）尚可利用 TSI 词典剪枝；
- **严禁在 Field 上做全文检索**：在高基数 Field `_value` 上执行正则属于纯 CPU 逐点硬扫，吞吐极低，切勿将时序数据库替代全文日志引擎。

```javascript
from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "api_metrics" and r.host =~ /^web-prod-/ and r._field == "latency_ms")
```

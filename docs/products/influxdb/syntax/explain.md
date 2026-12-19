# 执行计划与 Profiler 剖析

本页整理 InfluxDB 2.7 使用 Flux `profiler` 包排查慢查询、核验过滤/聚合是否下推至 TSM 存储层以及监控内存分配峰值的标准方法。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与算子剖析见 [InfluxDB 示例数据操作](../sample-data-ops)。

## 1. 剖析黄金命令：`import "profiler"` {#explain}

在 Flux 脚本顶部导入 `import "profiler"` 并设置 **`option profiler.enabledProfilers = ["query", "operator"]`**，执行后响应除返回业务结果表外，还会额外附带两张系统剖析表：

```javascript
import "profiler"

option profiler.enabledProfilers = ["query", "operator"]

from(bucket: "telemetry_lab")
  |> range(start: 2026-10-01T00:00:00Z, stop: 2026-10-01T02:00:00Z)
  |> filter(fn: (r) => r._measurement == "api_metrics" and r._field == "latency_ms")
  |> aggregateWindow(every: 15m, fn: mean, createEmpty: true)
```

---

## 2. 两张剖析表与下推判定红线

1. **`_measurement == "profiler/query"`**：记录整条查询的 `TotalDuration`、`CompileDuration`、`ExecuteDuration`、`MaxAllocated`（内存分配峰值字节数）及 `flux/query-plan` 拓扑图。
2. **`_measurement == "profiler/operator"`**：逐个算子列出 `Type`（如 `*universe.filterTransformation`、`*influxdb.readFilterSource`）、调用 `Count`、`MinDuration`、`MaxDuration` 与 `SumDuration`（纳秒）。

::: warning 存储层下推失败信号
若在 `profiler/operator` 表中发现 **`readFilterSource` 耗时极短而 `filterTransformation` 耗时极高**，说明过滤条件未能下推至 TSM/TSI 存储引擎（例如在 `filter()` 中使用了不支持下推的复杂表达式或对 Field 做了正则匹配），导致海量原始数据点被拉入 Flux 引擎逐条过滤，应优先改写前置 Tag 过滤条件。
:::

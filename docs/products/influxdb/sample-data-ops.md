---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# InfluxDB 示例数据操作

查看 Docker 容器（InfluxDB v2.7.12 · Flux TSM Engine）实测采集的时序查询结果、峰值内存分配指标与 `import "profiler"`（`profiler/query` + `profiler/operator`）算子级纳秒耗时分解。对应 Tag/Field 建模与 Flux 管道守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/influxdb.json" />

## 数据与运行范围

本组包含 8 段纯净 Flux 脚本，基于预留 `00:45 ~ 01:00` 采集断流窗口的确定性 Line Protocol 时序数据集构建，覆盖有界 `range()` 与 Tag 索引下推叠加空参数 `group()` 跨序列全局分页、`aggregateWindow` 15 分钟分桶与 `createEmpty: true` + `fill(value: 0)` 空桶补零、`fill(usePrevious: true)` LOCF 连续水位前向填充、`schema.fieldsAsCols()` 单趟宽表透视计算错误率（替代双流 `join`）、按地域重分组 `top(n: 2)` 提取峰值、`timedMovingAverage` 滑动时间窗平滑、左锚定前缀正则命中 TSM Tag 倒排剪枝，以及 `to(bucket:)` 相同时间戳自然键幂等覆盖写入。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 influxdb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/influxdb-samples)。

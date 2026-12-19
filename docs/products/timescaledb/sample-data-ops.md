---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# TimescaleDB 示例数据操作

查看 Docker 容器（TimescaleDB 2.21.0 · PostgreSQL 17.5）实测采集的时序超表（Hypertable）查询结果、命中 Chunk 数、`Shared Hit` 缓存块与 `EXPLAIN (ANALYZE, BUFFERS)` 执行计划。对应语法解析与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/timescaledb.json" />

## 数据与运行范围

本组包含 8 条时序 SQL 语句，基于跨越 4 天（按天分块为 4 个独立 Daily Chunk）的 1.26 万条传感器采样数据构建，覆盖左闭右开时间窗 Chunk 分块裁剪、`time_bucket` + `FILTER` 条件聚合、原生 `time_bucket_gapfill` 配合 `locf()` / `interpolate()` 空桶插值、`DISTINCT ON` 触发 `Custom Scan (SkipScan)` 跳跃扫描、时序窗口移动平均、`LEFT JOIN LATERAL` 最近告警、`JSONB` GIN 标签过滤，以及包含时间分区键的超表 `ON CONFLICT ... RETURNING`。

写操作案例在 `BEGIN ... ROLLBACK` 事务中隔离执行，执行前后超表行数与 Chunk 数量保持不变。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 timescaledb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/timescaledb-samples)。

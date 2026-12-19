---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# DuckDB 示例数据操作

查看基于官方 `debian:bookworm-slim` 容器与 SHA-256 校验锁定的官方 `duckdb` CLI（v2.0.1）实测采集的向量化分析查询结果、总耗时与 `EXPLAIN ANALYZE` 物理算子树。对应语法解析与避坑守则见[常用查询语法](./syntax/)，也可前往 [DuckDB WASM 浏览器实验台](/playground/duckdb) 交互练习。

<SampleDataWorkbench dataset-url="/sample-data/duckdb.json" />

## 数据与运行范围

本组包含 8 条纯 DuckDB SQL 语句，覆盖升降序默认 `NULLS LAST` 与 `IN (...)` vs `IN [...]` 三值逻辑对照、`GROUP BY ALL` + `time_bucket` + `approx_count_distinct` (HLL) 空桶补零、`ASOF LEFT JOIN` 时序最近邻报价对齐、`QUALIFY` 单层查询分组 Top-N、`LAST_VALUE (... IGNORE NULLS)` 前向填充、`STRUCT[]` 列表高阶函数 `lambda x:` 同元素过滤、`LEFT JOIN LATERAL UNNEST` 保留空列表展开，以及 `MERGE INTO ... RETURNING merge_action` 动作审计。

复现脚本、Compose 配置与原始记录见 [Hello Docker 的 duckdb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/duckdb-samples)。

---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# PostgreSQL 示例数据操作

查看 Docker 容器（PostgreSQL 18.6）实测采集的常用查询结果、毫秒耗时、`Shared Hit` 缓存块与 `EXPLAIN (ANALYZE, BUFFERS)` 执行计划。对应语法解析与避坑守则见[常用查询语法](./syntax/)，也可前往 [PGlite / PostgreSQL WASM 工作台](/playground/pglite) 交互练习。

<SampleDataWorkbench dataset-url="/sample-data/postgresql.json" />

## 数据与运行范围

本组包含 8 条纯 PostgreSQL SQL 语句，覆盖行值游标深分页、`FILTER` + `date_bin` 空桶补零、`width_bucket` 自定义分档、`LEFT JOIN LATERAL`、递归 CTE 原生 `CYCLE` 防环、`DISTINCT ON`、`JSONB` `@?` GIN 索引检索，以及 PostgreSQL 18 新增的 `ON CONFLICT ... RETURNING OLD.*, NEW.*`。

写操作案例在容器内的 `BEGIN ... ROLLBACK` 事务中隔离捕获真实返回行与执行计划，执行前后校验种子表行数与库存总和完全不变。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 postgres-samples](https://github.com/xy2401/hello-docker/tree/main/compose/postgres-samples)。

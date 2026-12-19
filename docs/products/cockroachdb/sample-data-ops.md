---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# CockroachDB 示例数据操作

查看 Docker 容器（CockroachDB 25.2.0）实测采集的分布式事务 SQL 结果、KV Span 读取指标与 `EXPLAIN ANALYZE` 执行剖析。对应多活事务语法与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/cockroachdb.json" />

## 数据与运行范围

本组包含 8 条可直接运行的纯净 SQL，基于确定性 `shop_lab` 库表与 `STORING` / `INVERTED` 索引构建，覆盖 `STORING` 覆盖索引配合复合键元组游标分页、CockroachDB 特有的 `NULL` 默认排序规则（`ASC` 置顶 / `DESC` 置底，与原生 PostgreSQL 相反）与 `NULLS LAST`、`FILTER (WHERE ...)` 条件聚合叠加 `generate_series` 空桶补零、`LEFT JOIN LATERAL` 横向 Top-N、`WITH RECURSIVE` 层级防环、`AS OF SYSTEM TIME '-1s'` 免锁历史快照一致性读、`JSONB` 倒排索引 `@>` 包含查询，以及原生 `UPSERT ... RETURNING`（包在 `BEGIN ... ROLLBACK` 中执行以保持种子数据不变）。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 cockroachdb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/cockroachdb-samples)。

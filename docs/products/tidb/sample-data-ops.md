---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# TiDB 示例数据操作

查看 Docker 容器（TiDB 8.5.0 · MySQL 协议）实测采集的分布式 SQL 查询结果、`actRows` 实测返回指标与 `EXPLAIN ANALYZE` 算子树（含 `root` 协调层与 `cop[tikv]` 存储下推）。对应语法对照与分布式调优守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/tidb.json" />

## 数据与运行范围

本组包含 8 条可直接运行的纯净 SQL，基于单节点 UniStore 模式容器内的确定性 `shop_lab` 数据集，覆盖 `<=>` NULL 安全相等与行值构造器游标深分页、`(col IS NULL)` 显式空值置底排序、递归 CTE 时间轴空桶补零与条件聚合、`ROW_NUMBER()` 分组 Top-N、递归树遍历、滑动时间帧均值、JSON 多值索引（`CAST(... AS CHAR(32) ARRAY)` + `MEMBER OF`）以及悲观事务内 `INSERT ... ON DUPLICATE KEY UPDATE VALUES(...)`（包在 `BEGIN ... ROLLBACK` 中确保种子数据零污染）。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 tidb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/tidb-samples)。

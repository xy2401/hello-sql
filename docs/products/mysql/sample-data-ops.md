---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# MySQL 示例数据操作

查看 Docker 容器（MySQL 8.4.11 LTS）实测采集的常用查询结果、算子累计处理行数与 `EXPLAIN ANALYZE` 树状执行计划。对应语法解析与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/mysql.json" />

## 数据与运行范围

本组包含 8 条纯 MySQL 8.4 SQL 语句，覆盖 `<=>` 空值安全与最左前缀游标深分页、`ORDER BY (col IS NULL)` 模拟 `NULLS LAST`、递归 CTE 时间轴空桶补零、8.0.14+ `LEFT JOIN LATERAL`、锚点 `CAST` 扩宽防截断递归、窗口函数分组 Top-N、InnoDB `CAST(... ARRAY)` 多值索引配合 `JSON_TABLE`，以及 `WITH PARSER ngram` 中文全文检索。

所有案例均在固定摘要的 `mysql:8.4` 容器内基于确定性 `utf8mb4_0900_ai_ci` 种子库实测采集，并通过 SHA-256 校验输入语句、返回结果与 `EXPLAIN ANALYZE` 原文。复现脚本与 Compose 配置见 [Hello Docker 的 mysql-samples](https://github.com/xy2401/hello-docker/tree/main/compose/mysql-samples)。

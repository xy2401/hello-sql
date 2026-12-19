---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# SQL Server 示例数据操作

查看 Docker 容器（SQL Server 2022 CU14 · 16.0.4135.4）实测采集的 T-SQL 查询结果、`STATISTICS IO` 真实逻辑读页数（`Logical Reads`）与 `SET STATISTICS XML ON` 实际算子执行计划。对应语法解析与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/mssqlserver.json" />

## 数据与运行范围

本组包含 8 条纯 T-SQL 语句（兼容级别 160），覆盖 `IS NOT DISTINCT FROM` 与 `OR` 展开复合游标多区间 `Index Seek`（`Scan count 2`）、`GENERATE_SERIES` + `DATE_BUCKET` + `APPROX_COUNT_DISTINCT` 空桶补零、`OUTER APPLY` 横向 Top-N、无 `RECURSIVE` 关键字递归 CTE 与 `MAXRECURSION`、`LAST_VALUE (...) IGNORE NULLS` 前向填充、`OPENJSON WITH` 数组同元素过滤、窗口分组 Top-N，以及并发安全的 `MERGE WITH (HOLDLOCK) ... OUTPUT $action, DELETED.*, INSERTED.*`。

写操作案例在 `BEGIN TRAN ... ROLLBACK TRAN` 事务中隔离捕获 `OUTPUT` 审计行与执行计划，种子表行数与库存总和保持不变。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 mssqlserver-samples](https://github.com/xy2401/hello-docker/tree/main/compose/mssqlserver-samples)。

---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Oracle Database 示例数据操作

查看官方免登录容器镜像（Oracle AI Database 26ai Free Lite · `23.26.4.0.0`）实测采集的常用查询结果、一致性逻辑读（`Buffers`）以及通过 `DBMS_XPLAN.DISPLAY_CURSOR(NULL, NULL, 'ALLSTATS LAST')` 捕获的 `E-Rows` vs `A-Rows` 真实游标执行计划。对应语法解析与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/oracle.json" />

## 数据与运行范围

本组包含 8 条纯 Oracle SQL 语句，运行于预置可插拔数据库 `FREEPDB1` 之上，覆盖 Oracle `VARCHAR2` 空串 `''` 等同 `NULL` 与 `DECODE` 空值安全比较、`OR` 复合游标命中 `WINDOW NOSORT STOPKEY` + `INDEX RANGE SCAN`、Oracle 26ai 原生 `FILTER (WHERE ...)` 条件聚合与 `APPROX_COUNT_DISTINCT` + `CONNECT BY` 空桶补零、`WIDTH_BUCKET` 与 `KEEP (DENSE_RANK FIRST)` 单趟极值提取、Oracle 26ai 新增 `QUALIFY` 分组 Top-N、`CONNECT BY NOCYCLE` 防环层级遍历、`LAST_VALUE (... IGNORE NULLS)` 前向填充、原生二进制 `JSON`（OSON）`LEFT OUTER JOIN JSON_TABLE` 保留空数组展开，以及去重安全的 `MERGE INTO` 配合 `JSON_TRANSFORM` 原地局部更新。

写操作案例在同一会话事务内捕获 `DBMS_XPLAN` 游标统计与合并后快照并执行 `ROLLBACK`，确保种子表行数与库存总和零改动。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 oracle-samples](https://github.com/xy2401/hello-docker/tree/main/compose/oracle-samples)。

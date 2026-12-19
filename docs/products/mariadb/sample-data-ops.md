---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# MariaDB 示例数据操作

查看 Docker 容器（MariaDB 11.8.8 LTS）实测采集的常用查询结果、毫秒耗时、`r_rows` 实测扫描行数与无 `EXPLAIN` 前缀的官方标准 `ANALYZE FORMAT=JSON` 执行计划。对应语法解析与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/mariadb.json" />

## 数据与运行范围

本组包含 8 条纯 MariaDB SQL 语句，覆盖 `<=>` 空值安全与复合索引游标深分页、`FETCH FIRST ... WITH TIES` 并列边界保留、内置 `seq_0_to_7` 虚拟序列引擎免递归空桶补零、`ROW_NUMBER()` 分组 Top-N、锚点 `CAST` 扩宽递归 CTE、`JSON_VALUE` 虚拟生成列索引、`LEFT JOIN JSON_TABLE` 数组展开，以及 MariaDB 原生支持的 `INSERT ... ON DUPLICATE KEY UPDATE ... RETURNING`。

写操作案例在容器内的 `START TRANSACTION ... ROLLBACK` 事务中隔离捕获返回行与执行计划，执行前后校验种子表行数完全不变。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 mariadb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/mariadb-samples)。

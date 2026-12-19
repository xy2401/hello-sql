---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# SQLite 示例数据操作

查看基于官方 `debian:bookworm-slim` 容器（SQLite 3.40.1 CLI）实测采集的常用查询结果、毫秒耗时与 `EXPLAIN QUERY PLAN` 索引检索树。对应语法解析与避坑守则见[常用查询语法](./syntax/)，也可前往 [SQLite WASM 浏览器实验台](/playground/sqlite) 交互练习。

<SampleDataWorkbench dataset-url="/sample-data/sqlite.json" />

## 数据与运行范围

本组包含 8 条纯 SQLite SQL 语句，覆盖 `IS NOT DISTINCT FROM` 与行值游标深分页、`FILTER` 条件聚合与递归 CTE 空桶补零、3.39+ 原生 `FULL OUTER JOIN` 双向对账、`instr()` 路径防环递归、显式 `UNBOUNDED FOLLOWING` 窗口帧与分组 Top-N、`->>` + `json_each` 同元素多条件匹配、保留原 `rowid` 且不误触发外键级联删除的 `ON CONFLICT DO UPDATE ... RETURNING`，以及内置 `FTS5` `tokenize = 'trigram'` 中文子串全文检索与高亮。

写操作案例在独立数据库副本上校验外键安全并保持种子库零改动。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 sqlite-samples](https://github.com/xy2401/hello-docker/tree/main/compose/sqlite-samples)。

---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# ClickHouse 示例数据操作

查看 Docker 容器（ClickHouse 25.8.32.4）实测采集的列式查询结果、扫描行数/字节、颗粒剪枝率（`Granules`）与 `EXPLAIN PLAN indexes = 1` 执行计划。对应语法解析与防 OOM 守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/clickhouse.json" />

## 数据与运行范围

本组包含 8 条纯 ClickHouse SQL 语句，覆盖 `MergeTree` 稀疏主键前缀 Granules 裁剪与元组游标翻页、`countIf` 组合子 + `uniq` HLL 近似去重 + `WITH FILL ... INTERPOLATE` 原生补零、`intDiv` 延迟直方图、`ASOF LEFT JOIN` 时序最近邻对齐（大表在左、小表在右）、`LIMIT n BY` 零子查询分组 Top-N、`QUALIFY` 窗口占比、`arrayExists` 同元素匹配，以及 `ReplacingMergeTree` 单趟 `argMax` 强一致去重。

所有案例均在固定摘要的 `clickhouse-server:25.8` 容器内实测采集，并通过 SHA-256 校验输入、输出与剪枝计划。复现脚本与 Compose 配置见 [Hello Docker 的 clickhouse-samples](https://github.com/xy2401/hello-docker/tree/main/compose/clickhouse-samples)。

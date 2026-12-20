---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# 示例数据操作

查看 Docker 已采集的 MFlix 查询结果、实测耗时与执行计划。下载、导入与采集方法见[示例数据](./sample-data)，常用查询写法对照见[常用查询与聚合语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/mongodb.json" />

## Atlas Local 检索补测 {#search-capture}

2026-12-20 在 WSL 的 Rootless Podman 中运行 MongoDB Atlas Local 8.0.40。补测复用了案例 17 返回的三条电影记录，原批次的两个跳过状态保留在上面的工作台中。

| 核对项 | 实际结果 |
| --- | --- |
| `movieSearchIndex` | 3 部电影均完成索引 |
| 案例 15 的原始关键词 `love` 和导演 `Christopher Nolan` | 这个子集内没有匹配影片 |
| 对照查询 `train` 和 `Edwin S. Porter` | 命中 1 部，片名为 *The Great Train Robbery* |
| 案例 16 的向量索引 | 2048 维索引可查询，集合为空。仍缺少真实的电影向量和查询向量 |

全量电影库的命中数仍需单独复核。对照查询沿用原管道，只改变两个参数。输入摘要、采集时间、镜像 ID 及返回值见下方记录。

::: details 查看独立记录
<<< ../../../demos/mongodb/search.json
:::

## 数据与运行范围

本组包含 22 个 JavaScript / mongosh 表达式，涵盖查询、新增、修改、删除、索引与聚合。2026-12-19 使用官方 `compose.yaml` 固定的 MongoDB 8.0.29、mongosh 2.10.0 容器采集了 20 份结果，并对其中 10 项只读查询与聚合管道同步采集了 `.explain('executionStats')` 执行计划、扫描键数/文档数与实测耗时；MongoDB Search 和向量搜索的两项额外环境未启用，页面保留跳过状态。

普通写入在临时练习库中准备和验证，采集后自动清理。ObjectId、日期和嵌套文档使用原始 Extended JSON 展示；表格按返回字段组织，JSON 视图保留完整结构，支持计划分析的只读查询可切换至「执行计划」视图核对 `EXPRESS_IXSCAN`、`IXSCAN`、`COLLSCAN`、`EQ_LOOKUP` 等阶段与扫描指标。

样例语句、结果与来源记录见 [Hello Docker 的 mongo-samples](https://github.com/xy2401/hello-docker/tree/main/compose/mongo-samples)。原始样例来自 MongoDB MFlix 应用，许可及采集信息可在工作台底部查看。

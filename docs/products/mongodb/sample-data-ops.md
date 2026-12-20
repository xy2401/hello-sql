---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

<script setup>
import { mongoSearch, movieRecommendations } from '../../.vitepress/theme/data/mongoSearch';
</script>

# 示例数据操作

查看 Docker 已采集的 MFlix 查询结果、实测耗时与执行计划。下载、导入与采集方法见[示例数据](./sample-data)，常用查询写法对照见[常用查询与聚合语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/mongodb.json" :supplement="mongoSearch" />

## Atlas Local 检索补测 {#search-capture}

以 **《黑客帝国》（The Matrix，1999）** 为例，直接复用 [MongoDB 官方电影样本](https://www.mongodb.com/docs/manual/sample-data/sample-mflix/)里现成的剧情向量。它由 `voyage-3-large` 生成，包含 2048 个 Float32 数值。检索过程中无需调用外部模型服务。

2026-12-20 在 WSL 的 Rootless Podman 中运行 Atlas Local 8.0.40。导入的 `movies` 有 21,349 条记录，`embedded_movies` 有 3,483 条，其中 3,403 条包含所需向量。

### 从原始结果到五部相似电影

[案例 16 的原始查询](./sample-data-ops?example=16-vector-search)返回五条文档。第一条是原片，分数为 1。《TRON: Legacy》出现两次，两条记录的 ID 不同，剧情向量相同。

下面展示精确检索的结果。先取 24 条候选，排除原片，按片名与年份合并同一组记录。同分时按文档 ID 排序。另用全部 3,403 条有效向量逐条计算余弦分数，复核前五部电影的 ID 与排序。

<table>
  <thead><tr><th>排名</th><th>片名</th><th>年份</th><th>MongoDB 分数</th><th>余弦复算</th></tr></thead>
  <tbody>
    <tr v-for="(movie, index) in movieRecommendations" :key="movie.id">
      <td>{{ index + 1 }}</td><td>{{ movie.title }}</td><td>{{ movie.year }}</td>
      <td>{{ movie.score.toFixed(7) }}</td><td>{{ movie.cosineScore.toFixed(7) }}</td>
    </tr>
  </tbody>
</table>

这里的分数为 `(1 + cosine) / 2`，表示向量之间的相似程度。按片名与年份分组是这份样本的展示规则。业务中有权威电影标识时，应优先使用该标识。详见[可执行的查询示例](./syntax/queries#vector)。

### 全文检索与对照

[案例 15](./sample-data-ops?example=15-search-movies) 在完整电影集合中按剧情词 `love` 和导演 `Christopher Nolan` 查询，结果为 0 部。把两个检索词改为 `train` 和 `Edwin S. Porter`，相同管道命中 *The Great Train Robbery*（1903）。这次检查使用了 `movieSearchIndex`。

::: details 查看两项补测的输入摘要、镜像与查询结果
<<< ../../../demos/mongodb/official-search.json
:::

## 数据与运行范围

本组包含 22 个 JavaScript / mongosh 表达式，涵盖查询、新增、修改、删除、索引与聚合。2026-12-19 使用官方 `compose.yaml` 固定的 MongoDB 8.0.29、mongosh 2.10.0 容器采集了 20 份结果，并对其中 10 项只读查询与聚合管道同步采集了 `.explain('executionStats')` 执行计划、扫描键数/文档数与实测耗时；这次原始批次中有两项跳过。工作台把它们标为“补测通过”，结果取自单独核验的 Atlas Local 记录。两批合计覆盖全部 22 项，保留原始 20 项通过、2 项跳过的采集记录。

普通写入在临时练习库中准备和验证，采集后自动清理。ObjectId、日期和嵌套文档使用原始 Extended JSON 展示；表格按返回字段组织，JSON 视图保留完整结构，支持计划分析的只读查询可切换至「执行计划」视图核对 `EXPRESS_IXSCAN`、`IXSCAN`、`COLLSCAN`、`EQ_LOOKUP` 等阶段与扫描指标。

样例语句、结果与来源记录见 [Hello Docker 的 mongo-samples](https://github.com/xy2401/hello-docker/tree/main/compose/mongo-samples)。原始样例来自 MongoDB MFlix 应用，许可及采集信息可在工作台底部查看。

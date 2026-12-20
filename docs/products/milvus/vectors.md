<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# Milvus 向量存储与检索

## 类型与版本 {#storage}

集合 Schema 可把主键、`FloatVector`、电影键与年份分开。二维示例假设已经创建并加载 `clips` 集合，主键为 `id`，向量字段为 `v`，度量为 COSINE。下面的电影源码包含完整建表和加载过程。

## 写入与查询 {#query}

```http
POST /v2/vectordb/entities/insert
Content-Type: application/json

{"collectionName":"clips","data":[{"id":2,"film":7,"year":2004,"v":[0.8,0.6]}]}

POST /v2/vectordb/entities/search
Content-Type: application/json

{
  "collectionName":"clips","annsField":"v","data":[[1,0]],
  "filter":"year >= 2000","limit":5,"outputFields":["film","year"],
  "consistencyLevel":"Strong"
}
```

## 距离与排序 {#distance}

REST 返回字段名为 `distance`，其方向取决于[度量类型](https://milvus.io/docs/metric.md)。选择 COSINE 时越大越相似，L2 则越小越近。`data` 的外层列表支持多个查询向量。

## 索引与执行计划 {#index}

本轮明确创建 `FLAT` 作为精确对照。换成 HNSW 或 IVF 系列时应重新记录建索引时间、加载完成状态、搜索参数和召回率，不要把 FLAT 的查询延迟算到近似索引上。

## 过滤与混合检索 {#hybrid}

用 [Milvus 过滤检索](https://milvus.io/docs/filtered-search.md)在引擎端限制 `film` 与 `year`，读取返回元数据再次核对。稠密向量和稀疏关键词通道应分别定义字段及度量，融合时用统一主键。

## 电影检索与验证 {#movies}

实测走 REST v2，显式使用 Strong 一致性，核对总数后查询。每次取出 24 条文档，在客户端按电影聚合为五项。

<VectorEvidence product="milvus" />

### 采集源码

<<< ../../../demos/milvus/vectors/search.py

服务请求与计时使用[公共采集器](https://github.com/xy2401/hello-docker/blob/main/scripts/vectors/movie_probe.py)。每个范围分别预热，结果在容器外与全量扫描核对。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

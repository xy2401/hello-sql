<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# Qdrant 向量存储与检索

## 类型与版本 {#storage}

一个 point 由 ID、向量和 payload 组成。集合定义维数与距离。编号使用文档行号，电影键放在 payload 中，这样同一电影的不同记录不会互相覆盖。参考 [Qdrant 集合](https://qdrant.tech/documentation/manage-data/collections/)。

## 写入与查询 {#query}

```http
PUT /collections/clips
Content-Type: application/json

{"vectors":{"size":2,"distance":"Cosine"}}

PUT /collections/clips/points?wait=true
Content-Type: application/json

{"points":[{"id":2,"vector":[0.8,0.6],"payload":{"film":7,"year":2004}}]}

POST /collections/clips/points/query
Content-Type: application/json

{
  "query":[1,0], "limit":5, "with_payload":true, "params":{"exact":true},
  "filter":{"must":[{"key":"year","range":{"gte":2000}}]}
}
```

## 距离与排序 {#distance}

这三个 HTTP 请求依次定义集合、写入文档与查询。Cosine 的 `score` 越大越近，示例约为 0.8。与本专题统一分数比较时转换为 `(1 + score) / 2`。

## 索引与执行计划 {#index}

以 [`exact: true`](https://qdrant.tech/documentation/search/search/) 做基准。近似请求使用 `exact: false`、`hnsw_ef=48`，建图配置为 `m=16`、`ef_construct=100`。服务报告已有索引向量后才开始采样。规划器仍可能按过滤选择性扫描部分分段。

## 过滤与混合检索 {#hybrid}

对 `film`、`year` 建整数 payload 索引。排除查询电影使用 `must_not`，年份范围使用 `must`，详见 [过滤条件](https://qdrant.tech/documentation/search/filtering/)。与稀疏向量做混合查询时，两路应采用相同的可见性过滤。

## 电影检索与验证 {#movies}

自己实现的基准程序不会读取数据库答案。下面将 Qdrant 的返回值与全库参考比较。即使该样本上近似检索命中全部五条，也仍需在更大集合上复测。

<VectorEvidence product="qdrant" />

### 采集源码

<<< ../../../demos/qdrant/vectors/search.py

服务请求与计时使用[公共采集器](https://github.com/xy2401/hello-docker/blob/main/scripts/vectors/movie_probe.py)。每个范围分别预热，结果在容器外与全量扫描核对。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# MongoDB 向量存储与检索

## 类型与版本 {#storage}

MongoDB Vector Search 可对指定字段建向量搜索索引。集合中的坐标可用数值数组或受支持的二进制向量表示。普通文档读写和向量搜索服务需要分别验证。这里使用 Atlas Local，已有[官方电影样本操作](./sample-data-ops#search-capture)可对照。

## 写入与查询 {#query}

```js
db.clips.insertMany([
  { _id: 1, year: 1999, v: [1, 0] },
  { _id: 2, year: 2004, v: [0.8, 0.6] }
])
db.runCommand({ createSearchIndexes: 'clips', indexes: [{
  name: 'angles', type: 'vectorSearch',
  definition: { fields: [
    { type: 'vector', path: 'v', numDimensions: 2, similarity: 'cosine' },
    { type: 'filter', path: 'year' }
  ] }
}] })
// 等待索引 queryable 且状态 READY 再查询
db.clips.aggregate([
  { $vectorSearch: { index: 'angles', path: 'v', queryVector: [1,0],
      exact: true, limit: 5, filter: { year: { $gte: 2000 } } } },
  { $project: { year: 1, score: { $meta: 'vectorSearchScore' } } }
])
```

## 距离与排序 {#distance}

使用 cosine 时，`vectorSearchScore` 已将余弦相似度 s 映射为 `(1 + s) / 2`。第二条文档的原始余弦为 0.8，分数约为 0.9，不应再次归一化。

## 索引与执行计划 {#index}

[`$vectorSearch`](https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/) 放在管道开头。`exact: true` 用于精确对照，近似模式改为 `numCandidates`。索引创建请求完成后还要等可查询状态，检查路径、维数、度量及索引构建进度。

## 过滤与混合检索 {#hybrid}

先在索引里声明 `film`、`year` 两个过滤字段。把排除电影和年份限制写进 `filter`，可以避免取完 Top-K 再删掉不合格电影。关键词检索可以另走 `$search`，两路按电影键合并。

## 电影检索与验证 {#movies}

官方样本的二进制向量已转为统一的 float32 文件。本轮在新的集合中按原值写入坐标数组，对比精确模式与 `numCandidates=120`。与原来直接查询官方集合的记录分开保存。

<VectorEvidence product="mongodb" />

### 采集源码

<<< ../../../demos/mongodb/vectors/search.js

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

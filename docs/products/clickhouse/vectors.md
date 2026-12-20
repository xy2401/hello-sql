<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# ClickHouse 向量存储与检索

## 类型与版本 {#storage}

以 `Array(Float32)` 保存坐标。`MergeTree` 排序键可服务于业务过滤。数组列应另加长度约束或在写入端核验，否则两条向量可能维数不同。参见 [ClickHouse 精确与近似向量查询](https://clickhouse.com/docs/engines/table-engines/mergetree-family/annindexes)。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (
  id UInt32, released UInt16, embedding Array(Float32),
  CONSTRAINT dim CHECK length(embedding) = 2
) ENGINE = MergeTree ORDER BY (released, id);
INSERT INTO clips VALUES (1, 1999, [1,0]), (2, 2004, [0.8,0.6]);
SELECT id, cosineDistance(embedding, [toFloat32(1), toFloat32(0)]) AS d
FROM clips WHERE released >= 2000 ORDER BY d LIMIT 5;
```

## 距离与排序 {#distance}

`cosineDistance` 越小越近。将查询坐标也转换成 Float32 可以明确与列的精度对齐。需要 L2 时换用 `L2Distance`，并重新核对索引度量。

## 索引与执行计划 {#index}

25.8 起提供 `vector_similarity` 向量相似度索引。按版本确认 HNSW 参数、维数及支持的距离函数。先执行 `EXPLAIN indexes = 1`，关注读取的数据片段和颗粒数量，避免把普通主键裁剪当成 ANN。

## 过滤与混合检索 {#hybrid}

当关键词、年份和向量条件同时存在，比较先预筛与先召回再过滤的结果。过滤比例很高时扩大候选或改用精确扫描。保留电影键以处理分区间的重复记录。

## 电影检索与验证 {#movies}

在 MergeTree 中用 `Array(Float32)` 存储向量，写入约束要求恰好 2,048 维。`cosineDistance` 计算四条查询向量与候选的距离，再按电影聚合并对两个年份范围分别排序。本次仅核对全量扫描结果。

<VectorEvidence product="clickhouse" />

### 采集源码

<<< ../../../demos/clickhouse/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

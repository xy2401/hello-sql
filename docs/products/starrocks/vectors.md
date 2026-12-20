<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# StarRocks 向量存储与检索

## 类型与版本 {#storage}

用 `ARRAY<FLOAT>` 保存稠密向量，写入前检查维数。普通的 [cosine_similarity](https://docs.starrocks.io/docs/sql-reference/sql-functions/math-functions/cos_similarity/) 可以直接对未单位化的非零向量计算余弦相似度。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id INT NOT NULL, embedding ARRAY<FLOAT> NOT NULL)
DUPLICATE KEY(id) DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO clips VALUES (1, [1.0, 0.0]), (2, [0.8, 0.6]);
SELECT id, cosine_similarity(embedding, ARRAY<FLOAT>[1.0, 0.0]) AS s
FROM clips ORDER BY s DESC, id LIMIT 2;
```

## 距离与排序 {#distance}

此函数给的是相似度，越大越近。`cosine_similarity_norm` 假设两个输入都已归一化，不能仅凭坐标在 0 与 1 之间就选它。电影程序保留原向量，并将分数线性映射到 0 至 1。

## 索引与执行计划 {#index}

查看目标版本的[向量索引条件](https://docs.starrocks.io/docs/table_design/indexes/vector_index/)。使用 `metric_type=cosine_similarity` 的近似索引时要匹配 `approx_cosine_similarity` 和降序 Top-N。用 `EXPLAIN` 对比精确与近似函数，检查计划是否真正采用索引。

## 过滤与混合检索 {#hybrid}

先核对维度表连接是否产生重复电影，再检查年份条件能否下推。若标题检索和向量检索各自截取候选，应在稳定主键上先合并、去重，最后按业务规则重排。

## 电影检索与验证 {#movies}

3.5.21 的测试直接使用 `cosine_similarity` 做数组精算。临时单节点表采用单副本，Stream Load 对每批导入数量做断言。此记录不提供 HNSW 或 IVFPQ 延迟。

<VectorEvidence product="starrocks" />

### 采集源码

<<< ../../../demos/starrocks/vectors/search.sql

### 建表与批量导入

<<< ../../../demos/vectors/import_olap.py

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

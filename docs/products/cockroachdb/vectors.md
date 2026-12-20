<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# CockroachDB 向量存储与检索

## 类型与版本 {#storage}

CockroachDB 有 `VECTOR` 列和与 pgvector 相近的距离运算符。检查集群版本、[向量索引](https://www.cockroachlabs.com/docs/stable/vector-indexes)可用性和前缀列设计。不能据此推断它加载了 PostgreSQL 扩展。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (
  tenant INT, id INT, v VECTOR(2), PRIMARY KEY (tenant, id),
  VECTOR INDEX by_tenant (tenant, v vector_cosine_ops)
);
INSERT INTO clips VALUES (7, 1, '[1,0]'), (7, 2, '[0.8,0.6]');
SELECT id, v <=> '[1,0]'::VECTOR AS d
FROM clips WHERE tenant = 7 ORDER BY d LIMIT 2;
```

## 距离与排序 {#distance}

`<=>` 返回余弦距离，`<->` 返回欧氏距离。索引若采用默认 L2 运算类，不能期待余弦查询复用相同的有序路径。

## 索引与执行计划 {#index}

通过 `EXPLAIN` 核实向量索引和前缀列约束是否被采用。CockroachDB 采用自己的分区式近似索引。这里的写法与 PostgreSQL 的 `USING hnsw` 有不同的构建和调参条件。

## 过滤与混合检索 {#hybrid}

租户是天然的等值前缀。再按年份范围过滤时，单独检查返回是否少于 K 条。关键词通道同样限制为当前租户，合并键应包含租户和文档 ID。

## 电影检索与验证 {#movies}

在单节点上用 `COPY` 导入 `VECTOR(2048)`，用 `<=>` 计算余弦距离。四个查询分别保留全库与 2000 年起的电影级前五名。这里验证精确运算，不涉及多节点执行计划或 C-SPANN 召回率。

<VectorEvidence product="cockroachdb" />

### 采集源码

<<< ../../../demos/cockroachdb/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

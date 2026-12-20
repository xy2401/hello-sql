<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# PostgreSQL 向量存储与检索

## 类型与版本 {#storage}

在安装了 [pgvector](https://github.com/pgvector/pgvector) 的实例中按数据库启用 `vector` 扩展。用 `vector(n)` 固定维数，把模型版本和业务字段存成独立列，便于在同一空间内查询。

## 写入与查询 {#query}

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE clips (id int PRIMARY KEY, released int, embedding vector(2));
INSERT INTO clips VALUES (1, 1999, '[1,0]'), (2, 2004, '[0.8,0.6]');
SELECT id, embedding <=> '[1,0]'::vector AS distance
FROM clips WHERE released >= 2000
ORDER BY embedding <=> '[1,0]'::vector LIMIT 5;
```

## 距离与排序 {#distance}

`<=>` 是余弦距离，越小越相似。`<->` 返回 L2 距离，`<#>` 返回负内积。若查询按余弦距离升序，可在投影中用 `1 - distance / 2` 映射到本专题的分数。

## 索引与执行计划 {#index}

余弦 HNSW 可写为 `CREATE INDEX ON clips USING hnsw (embedding vector_cosine_ops)`。用 `EXPLAIN (ANALYZE, BUFFERS)` 检查有序扫描。按原始距离升序加 `LIMIT` 更利于选用索引。HNSW 和 IVFFlat 的 `vector` 索引最多 2,000 维，`halfvec` 可到 4,000 维。转换精度后应重新验证召回率。

## 过滤与混合检索 {#hybrid}

年份和租户条件可建普通索引。近似扫描再过滤可能凑不齐 K 项，检查过滤后的数量和迭代扫描设置。关键词走全文检索时，逐路保留相同可见性条件，再[按名次合并](/matrix/vector-queries#fusion)。

## 电影检索与验证 {#movies}

本轮用 2,048 维 `vector` 列做精确扫描，按电影取最大分数。未把数据截到 2,000 维，也没有安装新的扩展包。

<VectorEvidence product="postgresql" />

### 采集源码

<<< ../../../demos/postgresql/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

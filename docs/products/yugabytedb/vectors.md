<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# YugabyteDB 向量存储与检索

## 类型与版本 {#storage}

YSQL 的 [pgvector 扩展](https://docs.yugabyte.com/stable/explore/ysql-language-features/pg-extensions/extension-pgvector/)提供向量类型与运算符。在目标数据库查询 `pg_available_extensions`，同时确认 YB 构建和扩展版本。

## 写入与查询 {#query}

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE segments (id bigint PRIMARY KEY, released int, embedding vector(2));
INSERT INTO segments VALUES (1, 1999, '[1,0]'), (2, 2004, '[0.8,0.6]');
SELECT id, embedding <=> '[1,0]'::vector AS distance
FROM segments WHERE released >= 2000
ORDER BY distance LIMIT 5;
```

## 距离与排序 {#distance}

`<=>` 返回余弦距离，升序排列。`1 - distance` 得到原始余弦相似度。查询与候选都必须来自相同的模型和维数。

## 索引与执行计划 {#index}

该产品使用 `ybhnsw` 访问方法。可在支持的版本上用 `CREATE INDEX NONCONCURRENTLY ON segments USING ybhnsw (embedding vector_cosine_ops)`，并用 `EXPLAIN (ANALYZE, DIST)` 检查远程读取。具体限制以 YSQL 版本为准。

## 过滤与混合检索 {#hybrid}

分片内候选数、跨分片汇总和年份条件都可能影响最终数量。做关键词混合检索时按全局文档键合并，避免各分片分别取一条后直接拼接。

## 电影检索与验证 {#movies}

这里使用单节点 YugabyteDB 的 YSQL 精确聚合查询。结果可以核对 SQL 与向量扩展，不包含跨节点网络、分片再均衡或 ybhnsw 性能。

<VectorEvidence product="yugabytedb" />

### 采集源码

<<< ../../../demos/yugabytedb/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

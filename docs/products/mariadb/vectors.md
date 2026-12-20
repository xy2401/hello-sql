<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# MariaDB 向量存储与检索

## 类型与版本 {#storage}

[MariaDB 11.7 起](https://mariadb.com/docs/server/reference/sql-structure/vectors/vector-overview)提供 `VECTOR(n)` 和 `VECTOR INDEX`。向量索引列声明为 `NOT NULL`。本例保证两项坐标且使用余弦距离。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (
  id INT PRIMARY KEY,
  embedding VECTOR(2) NOT NULL,
  VECTOR INDEX (embedding) DISTANCE=cosine
);
INSERT INTO clips VALUES (1, VEC_FromText('[1,0]')), (2, VEC_FromText('[0,1]'));
SELECT id, VEC_DISTANCE_COSINE(embedding, VEC_FromText('[1,0]')) AS d
FROM clips ORDER BY d LIMIT 2;
```

## 距离与排序 {#distance}

[`VEC_DISTANCE_COSINE`](https://mariadb.com/docs/server/reference/sql-functions/vector-functions/vec_distance_cosine) 按余弦距离升序。查询向量与记录 1 同向，记录 2 正交，对应距离约为 0 与 1。

## 索引与执行计划 {#index}

向量索引采用修改过的 HNSW 算法。索引的 `DISTANCE` 要和查询度量匹配。用 `EXPLAIN` 比较相同数据下的余弦和欧氏距离查询，确认哪一个可以利用索引。

## 过滤与混合检索 {#hybrid}

在 `WHERE` 中声明租户与年份条件，比较实际符合条件的行数、取回数和全量结果。若同时使用全文检索，按文档键与名次融合，避免直接相加不同范围的得分。

## 电影检索与验证 {#movies}

使用 `VEC_FromText` 将 3,403 行写入 `VECTOR(2048)`，以 `VEC_DISTANCE_COSINE` 计算全表距离。先排除查询电影，再取每部电影的最高分。这个表只有主键，结果用于检查精确排名，不代表向量索引的召回率。

<VectorEvidence product="mariadb" />

### 采集源码

<<< ../../../demos/mariadb/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

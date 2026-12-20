<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# SurrealDB 向量存储与检索

## 类型与版本 {#storage}

SurrealQL 可将数值数组作为记录字段，利用[向量函数](https://surrealdb.com/docs/reference/query-language/functions/database-functions/vector)做精确相似度计算。本例先定义表，确保当前已选定命名空间和数据库。

## 写入与查询 {#query}

```sql
DEFINE TABLE clips SCHEMALESS;
CREATE clips:one SET year = 1999, v = [1, 0];
CREATE clips:two SET year = 2004, v = [0.8, 0.6];
LET $q = [1, 0];
SELECT id, vector::similarity::cosine(v, $q) AS similarity
FROM clips WHERE year >= 2000 ORDER BY similarity DESC LIMIT 5;
```

## 距离与排序 {#distance}

`vector::similarity::cosine` 按降序排列，过滤后的 `clips:two` 分数为 0.8。数组长度一致且向量非零，余弦才有定义。欧氏距离函数要改成升序。

## 索引与执行计划 {#index}

选择 HNSW 时，需要在索引声明中指定维度和距离，再用匹配的 KNN 表达式并通过 `EXPLAIN` 核对路径。详见[相似度检索](https://surrealdb.com/docs/learn/data-models/vector-search/similarity-search)。本页源码使用数组函数遍历。

## 过滤与混合检索 {#hybrid}

在记录上先过滤年份和电影键，查询相关图关系时留意一对多的展开。若同时检索标题文本，可把两路结果映射到同一个电影键再做名次融合。

## 电影检索与验证 {#movies}

本轮在内存数据库中通过 HTTP SQL 接口写入，每批 8 条，避免大向量导致单个请求超过服务大小限制。查询耗时包括 SQL 文本解析和返回结果，不能直接代表 HNSW 的速度。

<VectorEvidence product="surrealdb" />

### 采集源码

<<< ../../../demos/surrealdb/vectors/search.py

服务请求与计时使用[公共采集器](https://github.com/xy2401/hello-docker/blob/main/scripts/vectors/movie_probe.py)。每个范围分别预热，结果在容器外与全量扫描核对。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

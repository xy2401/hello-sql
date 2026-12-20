<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# Apache Cassandra 向量存储与检索

## 类型与版本 {#storage}

Apache Cassandra 5.0 的 [Vector Search](https://cassandra.apache.org/doc/latest/cassandra/getting-started/vector-search-quickstart.html) 使用定长 `vector<float,n>` 和 SAI。以下 CQL 假设已经选择了可写的 keyspace。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id int PRIMARY KEY, embedding vector<float, 2>);
CREATE INDEX clips_ann ON clips (embedding) USING 'sai'
WITH OPTIONS = {'similarity_function': 'COSINE'};
INSERT INTO clips (id, embedding) VALUES (1, [1.0, 0.0]);
INSERT INTO clips (id, embedding) VALUES (2, [0.8, 0.6]);
SELECT id, similarity_cosine(embedding, [1.0, 0.0]) AS score
FROM clips ORDER BY embedding ANN OF [1.0, 0.0] LIMIT 2;
```

## 距离与排序 {#distance}

`ANN OF` 提供近邻顺序，投影中的 `similarity_cosine` 展示对应度量的分数。不要把相似度函数的输出当成 SQL 里的余弦距离升序排序。

## 索引与执行计划 {#index}

建索引时明确使用 `COSINE`，再确认 SAI 已经可以查询。先核对已知小向量，再调整维数。近似结果需与独立扫描对照，不能把同一条 ANN 请求的重复结果当作基准。

## 过滤与混合检索 {#hybrid}

按查询模式规划分区、标量索引和过滤字段。在当前版本允许的条件下限定业务范围。关键词来自另一检索服务时，合并前将业务键和可见性条件对齐。

## 电影检索与验证 {#movies}

文档行号是主键，同一部电影的不同向量会各自参与计算。先确认年份和向量两个 SAI 索引均可查询，再分别用 `similarity_cosine` 全量评分与 `ANN OF` 取候选。两路都在 CQL 中限制年份。客户端排除查询电影并合并同片结果。全量路径要传回全部合格行，近似路径最多传回 24 条，计时包含这部分差异。

<VectorEvidence product="cassandra" />

### 采集源码

<<< ../../../demos/cassandra/vectors/search.py

计时与电影去重使用 [Hello Docker 公共采集器](https://github.com/xy2401/hello-docker/blob/main/scripts/vectors/movie_probe.py)。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

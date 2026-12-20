# ScyllaDB 向量存储与检索

## 类型与版本 {#storage}

先按 [ScyllaDB 向量搜索指南](https://cloud.docs.scylladb.com/stable/vector-search/work-with-vector-search.html) 确认部署启用了配套的搜索能力。CQL 的定长向量列负责存储，ANN 查询还需要可用的向量索引服务。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id int PRIMARY KEY, embedding vector<float, 2>);
CREATE CUSTOM INDEX clips_vec ON clips (embedding)
USING 'vector_index' WITH OPTIONS = {'similarity_function': 'COSINE'};
INSERT INTO clips (id, embedding) VALUES (1, [1.0, 0.0]);
INSERT INTO clips (id, embedding) VALUES (2, [0.8, 0.6]);
SELECT id FROM clips ORDER BY embedding ANN OF [1.0, 0.0] LIMIT 2;
```

## 距离与排序 {#distance}

`ANN OF` 的近邻顺序随索引度量变化。这个查询只返回 ID。若要对外展示精确分数，可以读回候选向量并用相同公式复算。

## 索引与执行计划 {#index}

创建索引并等待服务就绪后，分别观察写入可见性、构建状态和查询结果。索引声明使用 `vector_index`，与 Cassandra 的 `sai` 有不同的部署依赖。

## 过滤与混合检索 {#hybrid}

按[目标版本的 SELECT 语法](https://docs.scylladb.com/manual/branch-2025.4/cql/dml/select.html)确认允许哪些标量条件。可见性无法在服务端表达时，应在受信任的应用端过滤，并检查候选不足的情况。

## 电影检索与验证 {#movies}

记录数据库和向量服务两个版本，测试写入到查询可见的间隔，再以全量结果核对召回。样本的同名电影要先归并再取五项。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

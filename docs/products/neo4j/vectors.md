# Neo4j 向量存储与检索

## 类型与版本 {#storage}

节点属性可以存储数值列表，具备原生 `VECTOR` 类型的版本还可选用相应类型。向量用于找起点，图关系用来回答这些作品之间的演员、导演或主题联系。

## 写入与查询 {#query}

```cypher
CREATE (:Movie {title:'Clip A', year:1999, embedding:[1.0,0.0]}),
       (:Movie {title:'Clip B', year:2004, embedding:[0.8,0.6]});

MATCH (m:Movie)
WHERE m.year >= 2000
RETURN m.title AS title,
       vector.similarity.cosine(m.embedding, [1.0,0.0]) AS score
ORDER BY score DESC, title LIMIT 5;
```

## 距离与排序 {#distance}

[`vector.similarity.cosine`](https://neo4j.com/docs/cypher-manual/current/functions/vector/) 是相似度函数，较大的结果更接近。示例按全部合格节点逐项计算，参数长度必须一致且向量有效。

## 索引与执行计划 {#index}

使用[向量索引](https://neo4j.com/docs/cypher-manual/current/indexes/search-indexes/vector-indexes/)时检查标签、属性、维数和相似度定义。用 `SHOW VECTOR INDEXES` 查看状态。支持 `SEARCH` 子句的版本可以通过索引找候选，逐节点函数本身不能证明已走索引。

## 过滤与混合检索 {#hybrid}

先取满足条件的种子节点，再沿关系扩展。若同一电影有多个演员，先按电影聚合关系再排序，避免演员较多的电影重复出现。图距离和语义相似度应分项解释。

## 电影检索与验证 {#movies}

为文档和电影设置不同的节点键。先验证相同电影下多份嵌入的归并规则，再把导演或演员关系加到展示中，检查排名是否意外改变。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

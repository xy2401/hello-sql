# Elasticsearch 向量存储与检索

## 类型与版本 {#storage}

用 [`dense_vector`](https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dense-vector) 显式指定维数与 `similarity`，避免依赖动态映射推断。以下 HTTP 示例创建二维字段，文档还有可筛选的年份。

## 写入与查询 {#query}

```http
PUT /clips
{"mappings":{"properties":{
  "v":{"type":"dense_vector","dims":2,"index":true,"similarity":"cosine"},
  "year":{"type":"integer"}
}}}

PUT /clips/_doc/2?refresh=wait_for
{"v":[0.8,0.6],"year":2004}

POST /clips/_search
{"size":5,"knn":{"field":"v","query_vector":[1,0],"k":5,
  "num_candidates":50,"filter":{"range":{"year":{"gte":2000}}}}}
```

## 距离与排序 {#distance}

`_score` 越大代表相关性越高，值与相似度类型和查询组合有关。单独的 cosine 向量查询使用 `(1 + cosine) / 2`。加入权重或关键词后，不能继续把 `_score` 当成单个向量的余弦值。

## 索引与执行计划 {#index}

核对实际索引映射、量化选项、分片数和 `num_candidates`。近似检索先找候选再合并，候选预算会影响召回。可在较小且已过滤的数据集上使用精确脚本评分复核。

## 过滤与混合检索 {#hybrid}

[`knn.filter`](https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-knn-query) 参与候选选择。语义检索和 `match` 关键词查询可分开取得名次，再使用 [RRF](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) 融合，避免任意相加不同量纲的分数。

## 电影检索与验证 {#movies}

先确认字段维数和索引版本是否接受 2,048 维，再选取 `k`、分片候选数与最终 `size`。分别记录原始近邻和按电影归并后的结果。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

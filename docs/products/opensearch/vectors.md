# OpenSearch 向量存储与检索

## 类型与版本 {#storage}

在启用 k-NN 的索引中声明 `knn_vector`，显式选维数、引擎与空间。目标引擎对维数、度量和过滤的支持不同，应查阅[方法与引擎对照](https://docs.opensearch.org/latest/field-types/supported-field-types/knn-methods-engines/)。

## 写入与查询 {#query}

```http
PUT /clips
{"settings":{"index.knn":true},"mappings":{"properties":{
  "v":{"type":"knn_vector","dimension":2,
    "method":{"name":"hnsw","engine":"lucene","space_type":"cosinesimil"}},
  "year":{"type":"integer"}
}}}

PUT /clips/_doc/2?refresh=wait_for
{"year":2004,"v":[0.8,0.6]}

POST /clips/_search
{"size":5,"query":{"knn":{"v":{"vector":[1,0],"k":5,
  "filter":{"range":{"year":{"gte":2000}}}}}}}
```

## 距离与排序 {#distance}

返回结果按 `_score` 从大到小排列。`cosinesimil` 是索引使用的空间标识。分数映射和引擎版本相关，对照时可先比较电影键，再对返回向量复算余弦。

## 索引与执行计划 {#index}

查看 `_mapping` 并核对实际的 `method`、`engine` 与 `space_type`。显式指定 HNSW 之后仍可能因过滤选择性而改走精确路径，不能从字段名推断单次请求使用的算法。

## 过滤与混合检索 {#hybrid}

在支持的引擎中把条件写入 KNN 的 `filter`，参阅[高效向量过滤](https://docs.opensearch.org/latest/vector-search/filter-search-knn/efficient-knn-filtering/)。若还要标题检索，先分别检查文本和向量候选，再配置融合。

## 电影检索与验证 {#movies}

二维例子仅用来核对接口。对 2,048 维电影数据要额外检查目标引擎的维度上限。不能将降低维度的结果直接计入本轮对照。

本产品尚无这批电影的实测记录。上面的语句用于说明接口与执行条件，不能据此推断检索耗时或召回率。

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

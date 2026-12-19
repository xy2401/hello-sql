# 执行计划与分片剖析

本页整理 OpenSearch 预检查询改写、采集分片算子微秒级耗时与基准压测避坑的标准做法。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与剖析见 [OpenSearch 示例数据操作](../sample-data-ops)。

## 1. 语法改写预检与 `"profile": true` 剖析 {#explain}

- **静态改写预检**：查看查询被 Lucene 改写成了什么算子（如 `TermInSetQuery` 或 `ConstantScoreQuery`）：**`GET /<idx>/_validate/query?rewrite=true`**；
- **真实分片算子剖析**：在 `_search` 请求体顶层加入 **`"profile": true`** 采集逐分片算子级微秒耗时：

```json
POST /catalog_orders/_search
{
  "profile": true,
  "size": 10,
  "query": {
    "bool": {
      "filter": [
        { "term": { "status": "PAID" } },
        { "range": { "price": { "gte": 120 } } }
      ]
    }
  }
}
```

---

## 2. 核心关注指标与压测红线

1. **查询算子剖析**：查看 `profile.shards[].searches[].query[]` 的算子类型（`BooleanQuery`、`IndexOrDocValuesQuery`、`AutomatonQuery`）与 `time_in_nanos`、`breakdown`（`build_scorer` / `next_doc` / `advance` 耗时占比）。
2. **聚合阶段剖析**：查看 `aggregations[]` 的 **`collect`** 与 **`post_collection`** 耗时，定位是文档收集还是协调/后处理成为瓶颈。

::: warning 压测避坑与生产红线
- Profile 本身探针开销大，**严禁在线上常开**；
- Profile 输出**不包含协调节点归并及 `_source` Fetch 磁盘读取耗时**；
- 做调优前后耗时对标前，须执行 **`POST /<idx>/_cache/clear`** 清除分片缓存，避免命中缓存干扰真实耗时。
:::

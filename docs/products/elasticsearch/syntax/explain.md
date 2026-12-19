# 执行计划与分片剖析

本页整理 Elasticsearch 排查慢查询、核验 Lucene 改写算子与剖析分片耗时的标准命令及压测红线。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测 JSON DSL 与 `profile` 耗时见 [Elasticsearch 示例数据操作](../sample-data-ops)。

## 1. 剖析命令：`/_validate/query` 与 `"profile": true` {#explain}

- **查询改写预检**：搜索引擎无独立的静态预估代价命令；想看查询被改写成了什么底层 Lucene 子句，可调用 **`GET /idx/_validate/query?rewrite=true`**。
- **真实分片耗时剖析**：在搜索请求体顶层加入 **`"profile": true`**（URL 建议附带 `?human=true` 方便阅读毫秒/微秒单位），逐分片采集 Lucene 算子与聚合阶段耗时：

```json
POST /restaurants/_search?human=true
{
  "profile": true,
  "size": 10,
  "query": {
    "bool": {
      "must": [{ "match": { "name": "riviera" } }],
      "filter": [{ "term": { "borough.keyword": "Brooklyn" } }]
    }
  }
}
```

---

## 2. 核心关注指标与生产压测红线

1. **算子级 `time_in_nanos` 与 `breakdown`**：逐分片查看 `searches[].query[]` 的耗时明细——例如 `create_weight` 过高常见于巨型 `terms` 列表或高维正则编译；`next_doc` / `advance` 过高说明倒排链表交集基数过大。
2. **分片剪枝与向量改写**：检查不相关的时间分片是否被成功改写为 **`MatchNoDocsQuery`**（接近 0 开销剪枝）；kNN 向量混合检索重点观察 `rewrite_time`。
3. **三大阶段占比**：分别对比 `query`、`collector`（如排序收集器）与 `aggregations` 三大块的耗时占比。

::: warning 生产红线与压测盲区
- **`"profile": true` 本身的计时采样开销极大，严禁在生产流量中常驻开启**；
- Profile 输出仅反映各数据分片内部 Lucene 检索与聚合阶段，**不包含协调节点排队、跨节点网络传输以及第二阶段读取 `_source`（Fetch Phase）的磁盘 I/O 耗时**！
- 做单查询调优前后耗时对比前，测试环境可通过 `POST /my-index/_cache/clear` 清除分片请求缓存与查询缓存，避免第二次查询直接命中缓存造成“优化成功”的假象。
:::

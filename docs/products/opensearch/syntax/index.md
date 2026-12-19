# OpenSearch 常用查询与调优 DSL

OpenSearch（2.x / 3.x）是源于 Apache Lucene 的开源分布式搜索与可观测性分析引擎，完整支持 JSON Query DSL、聚合框架、SQL / **PPL（Piped Processing Language）** 管道查询及混合向量检索。本页梳理 OpenSearch 3.2 在空值映射、`PIT + search_after` 深分页、`date_histogram` 与 HLL++ 去重、`nested`/`flat_object` 半结构化索引以及 `"profile": true` 分片级剖析中的实战规范（与 Elasticsearch 差异对照见 [Elasticsearch 常用查询语法](/products/elasticsearch/syntax/) 及 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测结果与剖析见 [示例数据操作](../sample-data-ops)）。

## 1. 空值索引规则、Mapping 大小写与 `PIT + search_after` 深分页 {#pagination}

- **`null` 与空数组默认不入索引**：字段值为 `null` 或 `[]` 时默认不产生倒排词项或 DocValues；过滤“字段存在且非空”用 `{"exists": {"field": "coupon"}}`，过滤“缺失或为 `null`”用 `bool.must_not` 包裹 `exists`（或在 Mapping 为标量配置同类型 `"null_value"`）。
- **大小写规则**：`"type": "text"` 经分词器默认小写化（全文相关性打分）；`"type": "keyword"` 按原始字节精确区分大小写（用于 `term`、`terms`、`sort` 与桶聚合）。
- **深分页标准方案**：`from + size` 默认受 `index.max_result_window = 10000` 保护；深翻页使用 **Point-in-Time (`POST /<idx>/_search/point_in_time?keep_alive=2m`)**（注意 OpenSearch 创建 PIT 的 REST 路径为 `/_search/point_in_time`，与 ES 的 `/_pit` 路径不同！）配合确定性多键 `sort` 与 **`search_after`**：

```json
{
  "size": 20,
  "query": {
    "bool": {
      "filter": [
        { "term": { "status": "PAID" } },
        { "range": { "price": { "gte": 120 } } }
      ]
    }
  },
  "sort": [
    { "created_at": "desc" },
    { "order_id": "desc" }
  ],
  "search_after": ["2026-10-01T01:10:00Z", "ORD-0015"]
}
```

---

## 2. 条件桶聚合、`cardinality` (HLL++) 与 `date_histogram` 空桶补零 {#aggregation}

- **条件聚合与近似去重**：在桶内嵌套 `filter` / `filters` 子聚合统计多条件指标；高基数 UV 去重使用 **`cardinality`**（HyperLogLog++，默认 `precision_threshold: 3000`，最高 `40000`）。
- **时间与数值分桶补零**：`date_histogram` 默认 `min_doc_count: 0`，配合 `extended_bounds`（结合外层 `range` 过滤限制扫描边界）即可将空白时间窗自动补 0；数值分档使用等宽 `histogram` 或左闭右开 `range` 聚合：

```json
{
  "size": 0,
  "query": {
    "range": { "created_at": { "gte": "2026-10-01T00:00:00Z", "lt": "2026-10-01T02:00:00Z" } }
  },
  "aggs": {
    "by_15m": {
      "date_histogram": {
        "field": "created_at",
        "fixed_interval": "15m",
        "min_doc_count": 0,
        "extended_bounds": { "min": "2026-10-01T00:00:00Z", "max": "2026-10-01T01:45:00Z" }
      },
      "aggs": {
        "failed_orders": { "filter": { "term": { "status": "FAILED" } } },
        "unique_customers": { "cardinality": { "field": "customer_id", "precision_threshold": 3000 } }
      }
    }
  }
}
```

---

## 3. 分组 Top-N（`top_hits` vs `collapse`）与 PPL 管道分析 {#joins-window}

- **反范式建模优先**：分布式分片架构不支持任意跨索引 `JOIN`（`join` 父子字段要求父子文档通过 `routing` 强绑同一分片且内存开销高）。
- **分组 Top-N 两种范式**：
  - 按组统计并附带每组前 N 条明细：`terms` 分桶内嵌 **`top_hits`**（指定 `size`、桶内 `sort` 与精简 `_source`）；
  - 顶层搜索结果按某维度去重仅留每组第 1 名：顶层 **`collapse: { "field": "category" }`**。
- **内置 SQL 与 PPL（Piped Processing Language）**：OpenSearch 原生内置 `/_plugins/_ppl` 端点（例如 `source=catalog_orders | where status = 'PAID' | stats count() as cnt, avg(price) as avg_p by category`），非常适合日志可观测性交互式管道排查。

---

## 4. `nested`、`flat_object`（对比 ES `flattened`）、乐观锁 Upsert 与 `wildcard` {#json-upsert-fts}

- **对象数组同元素匹配（`nested`）**：普通对象数组会被扁平化为多值平行数组引发跨元素错配；需要约束同一数组元素的多个字段时，必须映射 `"type": "nested"` 并用 `nested` 查询（可附带 `inner_hits` 返回命中的子元素）。
- **动态标签防 Mapping 爆炸（OpenSearch 关键命名差异！）**：
  - Elasticsearch 将扁平动态对象类型命名为 `flattened`，而 **OpenSearch 原生对应的字段类型为 `"type": "flat_object"`**！将不可控的动态键值对象（如 Kubernetes `labels`）映射为 `flat_object` 后，可直接用 `labels.env` 点号路径精确过滤且不会增加索引字段数。
- **幂等 Upsert 与乐观并发控制**：使用 `POST /<idx>/_update/<id>` 配合 `"doc_as_upsert": true`；并发防止旧版本覆盖新版本时携带 **`?if_seq_no=<n>&if_primary_term=<t>`**（冲突返回 HTTP `409`）。
- **子串与全文检索**：高基数路径的前导通配 `*abc*` 映射专用 **`"type": "wildcard"`**（基于 3-gram 倒排 + 二值校验）；全文算分条件放 `bool.must`（BM25），精确过滤条件一律放 `bool.filter` 复用 Roaring Bitmap 缓存。

---

## 5. 执行计划剖析黄金命令：`"profile": true` {#explain}

- **语法改写预检 vs 真实分片剖析**：
  - 静态查看查询被 Lucene 改写成了什么算子（如 `TermInSetQuery` 或 `ConstantScoreQuery`）：`GET /<idx>/_validate/query?rewrite=true`；
  - 真实采集分片算子级微秒耗时：在 `_search` 请求体顶层加入 **`"profile": true`**。
- **核心关注指标与压测红线**：
  1. 查看 `profile.shards[].searches[].query[]` 的算子类型（`BooleanQuery`、`IndexOrDocValuesQuery`、`AutomatonQuery`）与 `time_in_nanos`、`breakdown`（`build_scorer` / `next_doc` / `advance` 耗时占比）。
  2. 查看 `aggregations[]` 的 `collect` 与 `post_collection` 耗时。
  3. **压测避坑**：Profile 本身探针开销大，严禁在线上常开；且 Profile 不包含协调节点归并及 `_source` Fetch 磁盘读取耗时，对标前须执行 `POST /<idx>/_cache/clear` 清除分片缓存。

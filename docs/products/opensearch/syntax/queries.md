# 常用查询（Query DSL）

OpenSearch 完整支持基于 Apache Lucene 的 JSON Query DSL 与混合向量检索。本页聚焦只读查询（R）中的空值映射、`point_in_time` 深分页、`nested` 与 `flat_object` 半结构化查询以及通配/全文检索；写入与乐观锁见 [新增、更新、Upsert 与删除](./writes)，聚合与 PPL 管道见 [聚合、PPL 管道与分组 Top-N](./analytics)。

## 1. 空值索引规则、Mapping 大小写与 `PIT + search_after` 深分页 {#pagination}

- **`null` 与空数组默认不入索引**：字段值为 `null` 或 `[]` 时默认不产生倒排词项或 DocValues；过滤“字段存在且非空”用 `{"exists": {"field": "coupon"}}`，过滤“缺失或为 `null`”用 `bool.must_not` 包裹 `exists`（或在 Mapping 为标量配置同类型 `"null_value"`）。
- **大小写规则**：`"type": "text"` 经分词器默认小写化（全文相关性打分）；`"type": "keyword"` 按原始字节精确区分大小写（用于 `term`、`terms`、`sort` 与桶聚合）。
- **深分页标准方案**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：
  - `from + size` 默认受 `index.max_result_window = 10000` 保护；
  - 深翻页使用 **Point-in-Time (`POST /<idx>/_search/point_in_time?keep_alive=2m`)**（注意 OpenSearch 创建 PIT 的 REST 路径为 `/_search/point_in_time`，与 ES 的 `/_pit` 路径不同！）配合确定性多键 `sort` 与 **`search_after`**：

```json
POST /catalog_orders/_search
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

## 2. 对象数组 `nested` 与动态字段 `flat_object` {#json}

半结构化对象数组与不可控动态键值在 OpenSearch 中的 Mapping 选型须格外留意命名差异（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）：

- **对象数组同元素匹配（`nested`）**：普通对象数组会被扁平化为多值平行数组引发跨元素错配；需要约束同一数组元素的多个字段时，必须映射 `"type": "nested"` 并用 `nested` 查询（可附带 `inner_hits` 返回命中的子元素）。
- **动态标签防 Mapping 爆炸（OpenSearch 关键命名差异！）**：
  - Elasticsearch 将扁平动态对象类型命名为 `flattened`，而 **OpenSearch 原生对应的字段类型为 `"type": "flat_object"`**！
  - 将不可控的动态键值对象（如 Kubernetes `labels`）映射为 `flat_object` 后，可直接用 `labels.env` 点号路径精确过滤且不会增加索引字段数。

```json
// 1. nested 查询 + inner_hits 仅返回命中的子元素
POST /catalog_orders/_search
{
  "query": {
    "nested": {
      "path": "items",
      "inner_hits": { "size": 3 },
      "query": {
        "bool": {
          "filter": [
            { "term": { "items.sku": "SKU-SSD-2T" } },
            { "range": { "items.qty": { "gte": 2 } } }
          ]
        }
      }
    }
  }
}

// 2. flat_object 点号路径精确过滤（不会触发 Mapping 爆炸）
POST /k8s_events/_search
{
  "query": {
    "bool": {
      "filter": [
        { "term": { "labels.env": "prod" } },
        { "term": { "labels.tier": "gateway" } }
      ]
    }
  }
}
```

---

## 3. 子串通配 `wildcard` 与 BM25 全文检索 {#text}

跨库检索选型见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)：

- **前导通配用 `wildcard` 字段**：高基数路径的前导通配 `*abc*` 应映射专用 **`"type": "wildcard"`**（基于 3-gram 倒排 + 二值校验），避免全词典正则扫描普通 `keyword`。
- **算分与过滤分离**：全文算分条件放 `bool.must`（BM25），状态、租户、时间等精确过滤条件一律放 `bool.filter` 复用 Roaring Bitmap 缓存。

```json
POST /service_logs/_search
{
  "size": 20,
  "query": {
    "bool": {
      "must": [
        { "match": { "message": "circuit breaker open" } }
      ],
      "filter": [
        { "term": { "level": "ERROR" } },
        { "wildcard": { "endpoint": "*checkout/pay*" } }
      ]
    }
  }
}
```

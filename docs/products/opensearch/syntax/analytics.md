# 聚合、PPL 管道与分组 Top-N

OpenSearch 除完整的 JSON 聚合框架外，还原生内置 SQL 与 **PPL（Piped Processing Language）** 管道分析端点，兼顾报表聚合与可观测性交互排查。分片耗时剖析见 [执行计划与分片剖析](./explain)。

## 1. 条件桶聚合、`cardinality` (HLL++) 与 `date_histogram` 空桶补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)：

- **条件聚合与近似去重**：在桶内嵌套 `filter` / `filters` 子聚合统计多条件指标；高基数 UV 去重使用 **`cardinality`**（HyperLogLog++，默认 `precision_threshold: 3000`，最高 `40000`）。
- **时间与数值分桶补零**：`date_histogram` 默认 `min_doc_count: 0`，配合 `extended_bounds`（结合外层 `range` 过滤限制扫描边界）即可将空白时间窗自动补 0；数值分档使用等宽 `histogram` 或左闭右开 `range` 聚合：

```json
POST /catalog_orders/_search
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

## 2. 反范式边界与 PPL（Piped Processing Language）管道分析 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)：

- **反范式建模优先**：分布式分片架构不支持任意跨索引 `JOIN`（`join` 父子字段要求父子文档通过 `routing` 强绑同一分片且内存开销高），常规业务应在写入端采用宽表反范式或对象嵌套。
- **内置 SQL 与 PPL 管道查询**：OpenSearch 原生内置 `/_plugins/_ppl` 端点，使用类 Unix 管道风格串联过滤、聚合与排序，非常适合日志可观测性交互式排查：

```json
POST /_plugins/_ppl
{
  "query": "source=catalog_orders | where status = 'PAID' | stats count() as cnt, avg(price) as avg_p by category | sort - cnt"
}
```

---

## 3. 分组 Top-N：`top_hits` 与 `collapse` {#window}

分组取前 N 条按展示场景分为两种范式（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）：

- **按组统计并附带每组前 N 条明细**：`terms` 分桶内嵌 **`top_hits`**（指定 `size`、桶内 `sort` 与精简 `_source`）；
- **顶层搜索结果按某维度去重仅留每组第 1 名**：顶层使用 **`collapse: { "field": "category" }`**（支持外层正常分页）。

```json
// 1. terms + top_hits：每个品类取价格最高的前 2 笔订单摘要
POST /catalog_orders/_search
{
  "size": 0,
  "aggs": {
    "by_category": {
      "terms": { "field": "category", "size": 10 },
      "aggs": {
        "top_orders": {
          "top_hits": {
            "size": 2,
            "sort": [{ "price": "desc" }, { "order_id": "asc" }],
            "_source": ["order_id", "price", "created_at"]
          }
        }
      }
    }
  }
}

// 2. collapse：顶层结果按品类折叠，每类仅展示最新 1 条订单
POST /catalog_orders/_search
{
  "size": 10,
  "sort": [{ "created_at": "desc" }],
  "collapse": { "field": "category" }
}
```

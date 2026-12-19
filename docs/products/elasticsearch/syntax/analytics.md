# 聚合、关联边界与分组 Top-N

Elasticsearch 聚合框架（`aggs`）基于列存 DocValues 在各分片并行汇总后由协调节点归并；纯统计查询务必设置 **`"size": 0`** 跳过无意义的顶层文档 Fetch 阶段。分片耗时剖析见 [执行计划与分片剖析](./explain)。

## 1. 条件桶、`cardinality` (HLL++) 去重与时间直方图补零 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)：

- **条件聚合**：在同一遍扫描中统计不同条件子集使用 `filter`（单条件）或 `filters`（多命名分支）桶聚合。
- **HyperLogLog++ 近似去重（`cardinality`）**：
  - 默认 `precision_threshold: 3000`，最大允许设到 `40000`；每个桶在协调/数据节点上的内存开销约为 **`precision_threshold × 8 Bytes`**（阈值以内极度精确，超出后转入 HLL 固定内存估算；外层若有数万个 `terms` 桶嵌套 `cardinality`，切忌盲目拉满 `40000` 以防触发 Circuit Breaker 熔断）。
- **`date_histogram` 空桶补零与边界三剑客**：
  - `date_histogram` **默认 `min_doc_count: 0`**（在命中数据的首尾桶之间自动对空桶补 `0`）；
  - 若首尾时段本身无数据仍要铺满完整坐标轴，必须配置 **`extended_bounds`**；
  - **高频踩坑区分**：`extended_bounds` **既不会裁剪范围外的文档**（裁剪必须在外层 `query.bool.filter` 加 `range` 或在聚合配 `hard_bounds`），**也不会改变时间桶的自然对齐原点**（改变对齐偏移须配置 `offset` 或 `time_zone`）！

```json
POST /gateway-logs/_search
{
  "size": 0,
  "query": {
    "range": {
      "ts": { "gte": "2026-10-01T00:00:00+08:00", "lt": "2026-10-01T06:00:00+08:00" }
    }
  },
  "aggs": {
    "by_15m": {
      "date_histogram": {
        "field": "ts",
        "fixed_interval": "15m",
        "time_zone": "Asia/Shanghai",
        "min_doc_count": 0,
        "extended_bounds": {
          "min": "2026-10-01T00:00:00+08:00",
          "max": "2026-10-01T05:45:00+08:00"
        }
      },
      "aggs": {
        "err_5xx": { "filter": { "range": { "status_code": { "gte": 500 } } } },
        "approx_uv": { "cardinality": { "field": "user_id", "precision_threshold": 3000 } }
      }
    }
  }
}
```

---

## 2. 宽表反范式与父子 `join` 路由限制 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)：

- **关联红线与反范式优先**：搜索引擎不支持跨索引任意实时 `JOIN`，也不支持递归图遍历，90% 场景应采用写入端宽表反范式或对象嵌套（对象数组同元素约束见 [`nested`](./queries#json)）。
- **同索引父子文档 `"type": "join"` 限制**：
  - **强制要求所有子文档写入与更新时必须携带 `?routing=<parent_id>` 以保证父子落在同一物理分片**；
  - 运行时依赖 Global Ordinals 内存开销极高，仅在“一父对海量高频独立更新子文档”时谨慎选用，查询时通过 `has_child` / `has_parent` 关联。

```json
// 仅在已配置 join 字段且父子同 routing 分片时使用 has_child
POST /qa_index/_search
{
  "query": {
    "has_child": {
      "type": "answer",
      "query": { "term": { "accepted": true } }
    }
  }
}
```

---

## 3. 分组 Top-N：`collapse` 与 `top_hits` {#window}

搜索引擎没有关系型窗口函数，分组取前 N 条按展示形态分为两种标准模式（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）：

1. **顶层列表每组只取 Top-1 并支持外层翻页**：首选字段折叠 **`"collapse": {"field": "category_id"}`**（可附加 `inner_hits` 顺带展开该组前几条）；
2. **统计报表中每个聚合桶顺带展示前 N 条代表文档**：在 `terms` 聚合下嵌套 **`top_hits`** 子聚合（默认 `size: 3`；注意 **`top_hits` 无法作为外层 `terms` 桶的排序依据**，也不支持 `rescore`）。

```json
// 分组 Top-3：统计销量最高的 10 个品类，并附带每个品类评分最高的前 3 款商品摘要
POST /products/_search
{
  "size": 0,
  "aggs": {
    "top_categories": {
      "terms": { "field": "category.keyword", "size": 10 },
      "aggs": {
        "top_items": {
          "top_hits": {
            "size": 3,
            "sort": [{ "rating": { "order": "desc" } }, { "product_id": { "order": "asc" } }],
            "_source": ["product_id", "title", "rating"]
          }
        }
      }
    }
  }
}
```

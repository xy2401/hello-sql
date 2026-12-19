# Elasticsearch / OpenSearch 常用查询与调优 DSL

作为基于 Apache Lucene 的分布式倒排与列存（DocValues）检索引擎，Elasticsearch（8.x / 9.x）与 [OpenSearch](/products/opensearch/)（2.x / 3.x）在空值索引规则、深分页游标、HLL++ 去重、对象数组扁平化、乐观锁更新与分片级性能剖析上有一套与关系型数据库截然不同的工程规范（跨库对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测 JSON DSL 与 `profile` 耗时见 [示例数据操作](../sample-data-ops)）。

## 1. 空值不入索引、Mapping 大小写与 `PIT + search_after` 深分页 {#pagination}

- **`null` 与空数组默认不入索引**：
  - JSON 字段值为 `null` 或空数组 `[]` 时，Lucene **默认不为其写入任何倒排词项或 DocValues**；查“字段非空且存在”用 `{"exists": {"field": "tag"}}`，查“字段为 `null` 或缺失”用 `bool.must_not` 包裹 `exists`。若业务确需显式索引空值，须在 Mapping 中为标量字段配置同类型的 `"null_value"`。
- **大小写混合语义**：`"type": "text"` 经标准分词器默认转为小写（不区分大小写，用于全文打分）；`"type": "keyword"` 保留原始字节串**严格区分大小写**（用于精确过滤、排序与聚合；需不区分大小写的精确匹配可在 `keyword` 上挂载 `lowercase` normalizer）。
- **10,000 条深分页红线与 `PIT + search_after`**：
  - `"from" + "size"` 默认受 `index.max_result_window = 10000` 硬限制（调大该参数会让协调节点在内存中做 `O(分片数 × (from + size))` 堆归并，极易打爆 JVM Heap）；传统 `scroll` 已不再推荐用于实时在线分页。
  - **标准深分页方案**：先创建轻量快照视图 **Point in Time (`PIT`)**，排序列表指定业务排序键（引擎会自动追加隐式分片文档号 `_shard_doc` 作为唯一决胜键），下一页把上一页末条记录的 `sort` 数组原样传入 **`search_after`**：

```json
// 1. POST /orders/_pit?keep_alive=2m 取得 pit_id 后，执行游标翻页（精确过滤放进 bool.filter 免算分可缓存！）
POST /_search
{
  "size": 20,
  "pit": { "id": "46ToAwMDaWR5...", "keep_alive": "2m" },
  "query": {
    "bool": {
      "filter": [
        { "term": { "status": "PAID" } },
        { "range": { "created_at": { "gte": "2026-10-01T00:00:00Z", "lt": "2026-10-02T00:00:00Z" } } }
      ]
    }
  },
  "sort": [
    { "created_at": { "order": "desc", "missing": "_last" } }
  ],
  "search_after": [1759320000000, 40291]
}
```

---

## 2. 条件桶、`cardinality` (HLL++) 去重与时间直方图补零 {#aggregation}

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

## 3. 宽表反范式、父子 `join` 限制与分组 Top-N {#joins-window}

- **关联红线与父子 `join`**：
  - 搜索引擎不支持跨索引任意实时 `JOIN`，也不支持递归图遍历，90% 场景应采用写入端宽表反范式或对象嵌套。
  - 同索引内的父子文档 `"type": "join"` **强制要求所有子文档写入与更新时必须携带 `?routing=<parent_id>` 以保证父子落在同一物理分片**，且运行时依赖 Global Ordinals 内存开销极高，仅在“一父对海量高频独立更新子文档”时谨慎选用。
- **分组 Top-N 的两种模式**：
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

---

## 4. `nested`/`flattened`、乐观锁 Upsert 与 `wildcard` 全文检索 {#json-upsert-fts}

- **对象数组跨元素错配与 Mapping 选型**：
  - 普通 JSON 对象数组在 Lucene 底层会被扁平化为多值数组（`grades.grade: [A, B]`、`grades.score: [20, 6]`），直接查 `grade=A AND score<=10` 会发生跨元素误命中！**需要约束同一数组元素的多个属性时，Mapping 必须声明 `"type": "nested"` 并使用 `nested` 查询**（注意默认保护上限：单索引最多 50 个 `nested` 字段映射、单文档最多 10,000 个嵌套对象）。
  - 面对不可预知的动态标签/扩展属性 JSON，为防止动态字段撑爆集群元数据引发 **Mapping Explosion**，应将该对象映射为 **`"type": "flattened"`**。
- **幂等 Upsert、乐观并发控制与静默忽略陷阱**：
  - 局部幂等写入调用 `POST /idx/_update/<id>` 配合 **`"doc_as_upsert": true`**（或脚本初始化 `"scripted_upsert": true`）；高并发防丢更新必须附带从读取端拿到的乐观锁版本号 **`?if_seq_no=12&if_primary_term=1`**。
  - **两大隐蔽陷阱**：在 `_update` 请求体中**若同时传入 `"doc"` 和 `"script"`，`"doc"` 会被引擎完全静默忽略**！此外 `_update` 的 `doc_as_upsert` **不支持且不会执行 Ingest Pipeline**。
- **模糊通配与 BM25 全文检索**：
  - 在高基数日志消息、URL 或文件路径上跑前导通配 `*timeout*` 或正则，严禁扫普通 `keyword`，**应映射为专用的 `"type": "wildcard"` 字段**（基于 3-gram 倒排快速初筛 + Binary DocValues 精确复核）。
  - 自然语言全文检索查 `text` 字段（`match` / `multi_match` 算 BM25 相关性分），而状态、租户、时间等**不参与打分的精确过滤条件一律放进 `bool.filter`**（跳过算分并自动缓存 Roaring Bitmap）。

```json
// 1. nested 查询：严格保证同一个 grades 元素同时满足 grade == 'A' 且 score <= 10
POST /restaurants/_search
{
  "query": {
    "nested": {
      "path": "grades",
      "query": {
        "bool": {
          "filter": [
            { "term": { "grades.grade": "A" } },
            { "range": { "grades.score": { "lte": 10 } } }
          ]
        }
      }
    }
  }
}

// 2. 带乐观并发控制（if_seq_no + if_primary_term）的脚本化幂等 Upsert
POST /daily_metrics/_update/2026-10-01_checkout?if_seq_no=18&if_primary_term=1
{
  "script": {
    "source": "ctx._source.request_count = (ctx._source.request_count ?: 0) + params.inc; ctx._source.updated_at = params.now;",
    "params": { "inc": 1, "now": "2026-10-01T12:00:00Z" }
  },
  "upsert": {
    "metric_date": "2026-10-01",
    "service": "checkout",
    "request_count": 1,
    "updated_at": "2026-10-01T12:00:00Z"
  }
}
```

---

## 5. 执行计划剖析黄金命令：`"profile": true` {#explain}

- **剖析命令**：搜索引擎无独立的静态预估代价命令（想看查询被改写成了什么底层 Lucene 子句可调 `GET /idx/_validate/query?rewrite=true`）；查看真实分片执行耗时在搜索请求体顶层加入 **`"profile": true`**（URL 建议附带 `?human=true` 方便阅读毫秒/微秒单位）。
- **核心关注指标**：
  1. 逐分片查看 `searches[].query[]` 的 **`time_in_nanos`** 与 **`breakdown`**（例如 `create_weight` 过高常见于巨型 `terms` 列表或高维正则编译；`next_doc` / `advance` 过高说明倒排链表交集基数过大）。
  2. 检查不相关的时间分片是否被成功改写为 **`MatchNoDocsQuery`**（接近 0 开销剪枝）；kNN 向量混合检索重点观察 `rewrite_time`。
  3. 分别对比 `query`、`collector`（如排序收集器）与 `aggregations` 三大块的耗时占比。
- **生产红线与基准压测守则**：
  - **`"profile": true` 本身的计时采样开销极大，严禁在生产流量中常驻开启**；
  - Profile 输出仅反映各数据分片内部 Lucene 检索与聚合阶段，**不包含协调节点排队、跨节点网络传输以及第二阶段读取 `_source`（Fetch Phase）的磁盘 I/O 耗时**！
  - 做单查询调优前后耗时对比前，测试环境可通过 `POST /my-index/_cache/clear` 清除分片请求缓存与查询缓存，避免第二次查询直接命中缓存造成“优化成功”的假象。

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

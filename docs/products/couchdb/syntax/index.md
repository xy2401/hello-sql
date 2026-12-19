# Apache CouchDB 常用查询与调优语法（Mango & MapReduce）

Apache CouchDB 是原生基于 HTTP/JSON、采用追加写 B+Tree 存储与多版本冲突树（MVCC Revision Tree）以实现多主离线双向同步（Replication Protocol）的文档型数据库。本页梳理 CouchDB 3.5 在 Mango 声明式查询（`/_find`）、`bookmark` 游标翻页、MapReduce 预聚合视图（`/_design/.../_view`）、`$elemMatch` 数组匹配、`_rev` 乐观锁幂等更新以及 `/_explain` + `execution_stats` 索引诊断中的核心规范（容器实测结果与执行计划见 [示例数据操作](../sample-data-ops)）。

## 1. 字段存在/空值选择器、索引排序约束与 `bookmark` 游标深分页 {#pagination}

- **`null` 与字段缺失区分**：在 Mango 选择器（`selector`）中，`{"coupon_code": null}` 仅匹配显式存在且值为 `null` 的字段；检查字段是否存在使用 `{"coupon_code": {"$exists": true}}` / `{"$exists": false}`，或按 JSON 类型过滤 `{"$type": "null" | "string" | "number" | "array"}`。字符串比较默认严格按 UTF-8 / ICU 码位区分大小写。
- **Mango `sort` 的强索引耦合铁律**：CouchDB **不允许在无匹配索引的字段上做任意内存全表排序**（会直接报错 `no_usable_index` 或告警回退 `_all_docs`）！`sort` 数组中的字段顺序与升降序方向必须与某个 `type: "json"` 索引的字段前缀完全对齐，且选择器必须包含排序列的前置约束（如 `{"created_at": {"$gt": null}}`）。
- **`bookmark` 游标深分页**：大偏移量 `"skip": 5000` 依然会逐条扫过底层索引键；标准深翻页应将上一页响应返回的 **`"bookmark"`** 令牌原样传入下一页请求（或直接在索引键上加区间上限游标）：

```json
{
  "selector": {
    "status": "PAID",
    "created_at": { "$lt": "2026-10-01T01:30:00Z" }
  },
  "fields": ["_id", "customer_id", "status", "total_cents", "created_at"],
  "sort": [
    { "status": "desc" },
    { "created_at": "desc" }
  ],
  "use_index": "ddoc-orders-status-created",
  "limit": 5,
  "execution_stats": true
}
```

---

## 2. MapReduce Design View 增量预聚合与 `group_level` 多维上卷 {#aggregation}

- **为什么聚合不用 `/_find`**：Mango `/_find` 专注于在线文档检索，**本身不提供 `GROUP BY`、`SUM`、`AVG` 聚合阶段**！在 CouchDB 中，一切分组计数、求和、时间分桶都通过 **Design Document 的 MapReduce 视图** 实现——B+Tree 内部节点增量持久化预计算的 `_count` / `_sum` / `_stats` 值，查询时以 `O(log N)` 直接归并子树汇总值！
- **`group_level` 时间与多维层次上卷**：Map 函数发射复合数组键 `emit([category, year, month, day], total_cents)`，Reduce 声明内置原生 C/Erlang 聚合器 `"_stats"`（远快于自定义 JS Reduce 函数！），查询时通过 `group_level=1`（按品类）、`group_level=3`（按品类+年月）或 `startkey` / `endkey` 左闭右开区间读取：

```javascript
// Design Document (_id: "_design/analytics") 中的 Map 与内置 _stats Reduce 定义
{
  "views": {
    "sales_by_bucket": {
      "map": "function (doc) { if (doc.type === 'order' && doc.status === 'PAID') { emit([doc.bucket_15m, doc.category], doc.total_cents); } }",
      "reduce": "_stats"
    }
  }
}
// 查询 15 分钟时间桶汇总：GET /shop_lab/_design/analytics/_view/sales_by_bucket?group_level=1
```

---

## 3. 文档关系建模、“Linked Documents”单趟关联与分组 Top-N {#joins-window}

- **无服务端任意跨集合 Join**：CouchDB 所有文档位于同一 Database 命名空间，通过 `"type"` 字段或复合主键前缀（如 `"cust:01"`、`"ord:cust:01:20261001:001"`）在 `_all_docs` 自然聚簇。
- **View Linked Documents 关联技巧**：在 Map 函数中发射 `emit(doc.customer_id, { "_id": doc.parent_customer_doc_id })`，查询视图时附带 `?include_docs=true` 即可单次 HTTP 请求取回关联的目标文档。
- **分组区间查询**：构建复合视图键 `[category, revenue_cents]`，利用 `descending=true&startkey=["storage", {}]&endkey=["storage", 0]&limit=2` 定位单品类 Top-N。

---

## 4. 数组 `$elemMatch`、MVCC `_rev` 乐观锁更新与批量 `_bulk_docs` {#json-upsert-fts}

- **半结构化数组匹配**：
  - 判断标量数组包含某标签：`{"tags": {"$in": ["enterprise"]}}` 或 `{"tags": {"$all": ["prod", "vip"]}}`；
  - 对象数组**同元素多条件匹配**必须使用 **`"$elemMatch"`**（如 `{"items": {"$elemMatch": {"qty": {"$gte": 4}, "unit_cents": {"$lt": 3000}}}}`），防止跨元素误命中（注意 `$elemMatch` 在普通 `json` 索引上属于内存过滤，前置条件应先命中高选择性索引列）。
- **幂等写入与 `_rev` 冲突乐观锁**：
  - CouchDB 每次修改文档**必须携带当前最新版本号 `"_rev"`**（`PUT /db/<id>`），版本不匹配立即返回 HTTP `409 Conflict`——天然杜绝并发盲写丢更新！
  - 高吞吐写入一律合并为 **`POST /db/_bulk_docs`** 批处理以分摊 fsync 与 B+Tree 节点重写开销。
- **正则与全文检索**：`"$regex"` 在无前缀索引约束时会触发全库扫描；大规模全文与分词检索需配置集成 Clouseau / Nouveau（Apache Lucene 引擎扩展）并使用 `/_design/.../_nouveau/...`。

---

## 5. 执行计划黄金命令：`POST /<db>/_explain` + `"execution_stats": true` {#explain}

- **静态索引选择预检**：将 `/_find` 请求体原样发往 **`POST /<db>/_explain`**（不执行扫描），核验 `index.ddoc` 与 `index.name` 是否命中预期索引——**一旦看到 `"index": { "name": "_all_docs", "type": "special" }`，即代表退化成了全库主键硬扫**！
- **生产防退化守则**：在业务 `/_find` 请求中显式锁定 **`"use_index": "ddoc-name"`**，避免因选择器微调悄然回退到 `_all_docs`。
- **实测扫描指标采集**：在 `/_find` 请求体附加 **`"execution_stats": true`**，重点监控返回体中的：
  - `total_keys_examined`（扫描的索引键数）与 `total_docs_examined`（回表读取文档数）对比 `results_returned`（最终返回数）；
  - `execution_time_ms`（服务端实测毫秒耗时）。

# 新增、更新、Upsert 与删除

本页整理 Elasticsearch 变更类操作（C / U / D）的高频 REST API 写法，涵盖单条/批量写入、局部更新、乐观并发控制 Upsert 以及安全删除与生命周期清理。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测样例见 [示例数据操作](../sample-data-ops)。

## 1. 新增与批量写入 {#insert}

- **单条创建**：`POST /<idx>/_doc` 由引擎自动生成 `_id`；若需保证“仅在文档不存在时创建、冲突即报错”避免静默覆盖，使用 **`PUT /<idx>/_create/<id>`**（已存在时返回 HTTP `409 Conflict`）。
- **批量写入（`_bulk`）**：高吞吐写入一律合并为 NDJSON 格式的 `POST /_bulk`，单批体积控制在 **5–15 MB**，并检查响应中的 `errors: true` 与逐条 `items[].*.status`。

```json
// 1. 严格仅新建（存在相同 _id 时返回 409 Conflict）
PUT /orders/_create/ORD-20261001-01
{
  "status": "PAID",
  "amount_cents": 19900,
  "created_at": "2026-10-01T12:00:00Z"
}

// 2. 批量写入（NDJSON：每条操作由动作行 + 文档行组成，末尾须有换行符）
POST /_bulk
{ "index": { "_index": "orders", "_id": "ORD-20261001-02" } }
{ "status": "PAID", "amount_cents": 8800, "created_at": "2026-10-01T12:01:00Z" }
{ "create": { "_index": "orders", "_id": "ORD-20261001-03" } }
{ "status": "PENDING", "amount_cents": 4500, "created_at": "2026-10-01T12:02:00Z" }
```

---

## 2. 局部更新与按条件批量更新 {#update}

- **单文档局部更新**：`POST /<idx>/_update/<id>` 使用 `"doc"` 合并指定字段（未改动时返回 `result: "noop"`），或使用 `"script"` 执行原子自增、数组追加等变更。
- **按条件批量更新**：`POST /<idx>/_update_by_query?conflicts=proceed` 底层会先执行快照检索再分批重写文档；生产大索引务必附加 `slices=auto` 与 `requests_per_second` 限流，避免打满写入线程池。

```json
// 局部修改指定字段（不覆盖文档中的其余字段）
POST /orders/_update/ORD-20261001-01
{
  "doc": {
    "status": "SHIPPED",
    "updated_at": "2026-10-01T13:00:00Z"
  }
}
```

---

## 3. 幂等 Upsert、乐观并发控制与静默忽略陷阱 {#upsert}

- **局部幂等写入**：调用 `POST /<idx>/_update/<id>` 配合 **`"doc_as_upsert": true`**（或脚本初始化 **`"scripted_upsert": true`**）。
- **乐观并发控制（OCC）**：高并发防丢更新必须附带从读取端拿到的版本号 **`?if_seq_no=12&if_primary_term=1`**（版本不匹配返回 HTTP `409 Conflict`，应用层重读并重试）。
- **两大隐蔽陷阱**：
  1. 在 `_update` 请求体中**若同时传入 `"doc"` 和 `"script"`，`"doc"` 会被引擎完全静默忽略**！
  2. `_update` 的 `doc_as_upsert` **不支持且不会执行 Ingest Pipeline**（需要走 Pipeline 清洗的写入应改用 `_doc` / `_bulk`）。

```json
// 带乐观并发控制（if_seq_no + if_primary_term）的脚本化幂等 Upsert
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

## 4. 删除与索引生命周期清理 {#delete}

- **按 ID 删除**：`DELETE /<idx>/_doc/<id>` 在 Lucene 底层先写入删除标记（Tombstone），待后台段合并（Segment Merge）时物理回收磁盘空间。
- **按条件删除**：`POST /<idx>/_delete_by_query?conflicts=proceed` 仅适合零星历史清理；对按时间滚动的日志、指标与事件索引，**严禁定时跑全索引大范围 `_delete_by_query`**，应通过 **ILM（Index Lifecycle Management）** 直接整索引删除（`DELETE /logs-2026.09`），做到近零 I/O 瞬间释放空间。

```json
// 1. 删除单条文档
DELETE /orders/_doc/ORD-20261001-03

// 2. 按条件限速清理少量过期草稿
POST /orders/_delete_by_query?conflicts=proceed&requests_per_second=500
{
  "query": {
    "bool": {
      "filter": [
        { "term": { "status": "DRAFT" } },
        { "range": { "created_at": { "lt": "2026-09-01T00:00:00Z" } } }
      ]
    }
  }
}
```

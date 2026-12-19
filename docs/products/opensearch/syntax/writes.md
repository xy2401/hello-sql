# 新增、更新、Upsert 与删除

本页整理 OpenSearch 变更类操作（C / U / D）的高频 REST API 写法，包括单条/批量写入、局部更新、乐观锁幂等 Upsert 以及安全删除与 ISM 生命周期清理。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测样例见 [示例数据操作](../sample-data-ops)。

## 1. 新增与批量写入 {#insert}

- **单条写入**：`POST /<idx>/_doc` 自动生成 `_id`；若要求主键冲突时拒绝覆写，使用 **`PUT /<idx>/_create/<id>`**（已存在返回 HTTP `409 Conflict`）。
- **批量写入（`_bulk`）**：使用 NDJSON 格式调用 `POST /_bulk`，单批体积控制在 5–15 MB，写后检查顶层 `errors` 标记与失败条目详情。

```json
// 1. 仅不存在时创建（防覆盖）
PUT /catalog_orders/_create/ORD-0021
{
  "order_id": "ORD-0021",
  "status": "PAID",
  "price": 249.0,
  "created_at": "2026-10-01T02:00:00Z"
}

// 2. 批量写入（NDJSON）
POST /_bulk
{ "index": { "_index": "catalog_orders", "_id": "ORD-0022" } }
{ "order_id": "ORD-0022", "status": "PAID", "price": 180.0, "created_at": "2026-10-01T02:05:00Z" }
{ "create": { "_index": "catalog_orders", "_id": "ORD-0023" } }
{ "order_id": "ORD-0023", "status": "PENDING", "price": 95.0, "created_at": "2026-10-01T02:06:00Z" }
```

---

## 2. 局部更新与按条件更新 {#update}

- **单条局部更新**：`POST /<idx>/_update/<id>` 通过 `"doc"` 合并修改字段，或通过 `"script"` 执行原子增量变更。
- **批量按条件更新**：`POST /<idx>/_update_by_query?conflicts=proceed` 可批量修正历史文档，生产大索引建议配合 `requests_per_second` 限流。

```json
POST /catalog_orders/_update/ORD-0021
{
  "doc": {
    "status": "COMPLETED",
    "updated_at": "2026-10-01T03:00:00Z"
  }
}
```

---

## 3. 幂等 Upsert 与乐观并发控制 {#upsert}

- **局部幂等写入**：使用 `POST /<idx>/_update/<id>` 配合 **`"doc_as_upsert": true`**（文档不存在则插入，已存在则局部合并）。
- **乐观并发控制（OCC）**：并发场景防止旧版本覆盖新版本时，携带从读取响应中获取的 **`?if_seq_no=<n>&if_primary_term=<t>`**（版本冲突立即返回 HTTP `409`）。

```json
// 带乐观并发控制的幂等 Upsert（冲突返回 HTTP 409）
POST /catalog_orders/_update/ORD-0021?if_seq_no=5&if_primary_term=1
{
  "doc": {
    "order_id": "ORD-0021",
    "status": "PAID",
    "price": 249.0,
    "updated_at": "2026-10-01T02:10:00Z"
  },
  "doc_as_upsert": true
}
```

---

## 4. 删除与 ISM 生命周期清理 {#delete}

- **单条删除**：`DELETE /<idx>/_doc/<id>` 写入逻辑删除标记，由后台段合并回收磁盘。
- **按条件删除与 ISM 策略**：`POST /<idx>/_delete_by_query?conflicts=proceed` 仅适用于小规模精确清理；日志与监控类按时间滚动的索引应配置 **ISM（Index State Management）** 策略定期整索引删除（`DELETE /logs-2026.09`），避免海量重写与合并风暴。

```json
// 1. 按 ID 删除单条文档
DELETE /catalog_orders/_doc/ORD-0023

// 2. 按条件限速清理测试订单
POST /catalog_orders/_delete_by_query?conflicts=proceed&requests_per_second=500
{
  "query": {
    "term": { "status": "CANCELLED" }
  }
}
```

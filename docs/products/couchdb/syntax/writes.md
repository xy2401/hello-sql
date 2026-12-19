# 新增、更新、乐观锁与删除

Apache CouchDB 采用追加写 B+Tree 存储与多版本冲突树（MVCC Revision Tree）以支持多主离线双向同步（Replication Protocol）。本页整理变更类操作（C / U / D）的高频 HTTP API 写法；跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测样例见 [示例数据操作](../sample-data-ops)。

## 1. 新增与批量 `_bulk_docs` 写入 {#insert}

- **单条创建**：推荐使用 **`PUT /<db>/<doc_id>`** 显式指定业务主键（便于幂等重试与 `_all_docs` 前缀聚簇）；也可使用 `POST /<db>` 由服务端生成 UUID。
- **高吞吐批量写入**：生产写入一律合并为 **`POST /<db>/_bulk_docs`** 批处理，以分摊 fsync 与 B+Tree 节点重写开销。

```json
// 1. 指定业务主键创建单条文档
PUT /shop_lab/ord:cust:01:20261001:001
{
  "type": "order",
  "customer_id": "cust:01",
  "status": "PAID",
  "total_cents": 19900,
  "created_at": "2026-10-01T01:00:00Z"
}

// 2. 批量写入（_bulk_docs）
POST /shop_lab/_bulk_docs
{
  "docs": [
    { "_id": "ord:cust:01:20261001:002", "type": "order", "status": "PAID", "total_cents": 8800 },
    { "_id": "ord:cust:02:20261001:001", "type": "order", "status": "PENDING", "total_cents": 4500 }
  ]
}
```

---

## 2. 整文档更新 {#update}

CouchDB 不提供服务端局部字段 Patch 语法：修改文档时需先读取当前完整文档，合并变更字段后携带最新的 **`"_rev"`** 整文档写回 `PUT /<db>/<doc_id>`。写成功后响应返回新的版本号（如 `"rev": "2-..."`）。

```json
PUT /shop_lab/ord:cust:01:20261001:001
{
  "_id": "ord:cust:01:20261001:001",
  "_rev": "1-9c65296036141e575d32ba9c034dd3ee",
  "type": "order",
  "customer_id": "cust:01",
  "status": "SHIPPED",
  "total_cents": 19900,
  "created_at": "2026-10-01T01:00:00Z"
}
```

---

## 3. MVCC `_rev` 乐观锁与幂等写入 {#upsert}

- **强制 `_rev` 乐观锁**：CouchDB 每次修改已有文档**必须携带当前最新版本号 `"_rev"`**（`PUT /db/<id>`），若并发写入导致版本不匹配，引擎立即返回 HTTP **`409 Conflict`**——天然杜绝并发盲写丢更新！
- **幂等 Upsert 工程模式**：
  1. 首次创建按确定性业务 `_id` 直接 `PUT /db/<id>`（不带 `_rev`）；
  2. 若收到 `409 Conflict`（文档已存在或版本过期），重新 `GET /db/<id>` 拉取最新文档与 `_rev`，在应用层合并状态后再次 `PUT` 重试；
  3. 批量场景在 `_bulk_docs` 中逐条检查返回数组中是否含 `"error": "conflict"`，仅对冲突项重试。

---

## 4. 删除与墓碑机制 {#delete}

- **单条删除**：`DELETE /<db>/<doc_id>?rev=<current_rev>`（同样需要携带最新 `_rev`）。
- **批量删除**：在 `POST /<db>/_bulk_docs` 的文档体中显式传入 `"_deleted": true` 与当前 `"_rev"`。
- **墓碑（Tombstone）提示**：为了在多主双向同步（Replication）时把删除动作传播到其他节点，CouchDB 删除文档后会保留轻量的墓碑版本；历史修订版磁盘空间由后台 Compaction 回收，切忌随意对同步中的库执行破坏复制一致性的 `_purge`。

```json
// 通过 _bulk_docs 批量逻辑删除（写入 _deleted: true 墓碑）
POST /shop_lab/_bulk_docs
{
  "docs": [
    {
      "_id": "ord:cust:02:20261001:001",
      "_rev": "1-4a7e4ae49c4366eaed8edeaea8f784ad",
      "_deleted": true
    }
  ]
}
```

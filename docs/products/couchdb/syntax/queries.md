# 常用查询（Mango）

Apache CouchDB 原生基于 HTTP/JSON 与追加写 B+Tree 存储，在线条件检索主要通过 Mango 声明式查询端点 **`POST /<db>/_find`** 完成。本页聚焦只读查询（R）的空值语义、排序索引耦合、`bookmark` 深分页、数组 `$elemMatch` 与全文扩展；写入与乐观锁见 [新增、更新、乐观锁与删除](./writes)，分组汇总见 [MapReduce 视图、关联与分组 Top-N](./analytics)。

## 1. 字段存在/空值选择器、索引排序约束与 `bookmark` 游标深分页 {#pagination}

- **`null` 与字段缺失区分**：在 Mango 选择器（`selector`）中，`{"coupon_code": null}` 仅匹配显式存在且值为 `null` 的字段；检查字段是否存在使用 `{"coupon_code": {"$exists": true}}` / `{"$exists": false}`，或按 JSON 类型过滤 `{"$type": "null" | "string" | "number" | "array"}`。字符串比较默认严格按 UTF-8 / ICU 码位区分大小写。
- **Mango `sort` 的强索引耦合铁律**：CouchDB **不允许在无匹配索引的字段上做任意内存全表排序**（会直接报错 `no_usable_index` 或告警回退 `_all_docs`）！`sort` 数组中的字段顺序与升降序方向必须与某个 `type: "json"` 索引的字段前缀完全对齐，且选择器必须包含排序列的前置约束（如 `{"created_at": {"$gt": null}}`）。
- **`bookmark` 游标深分页**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：大偏移量 `"skip": 5000` 依然会逐条扫过底层索引键；标准深翻页应将上一页响应返回的 **`"bookmark"`** 令牌原样传入下一页请求（或直接在索引键上加区间上限游标）：

```json
POST /shop_lab/_find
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

## 2. 半结构化数组与 `$elemMatch` 查询 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)：

- **标量数组包含**：判断标量数组包含某标签使用 `{"tags": {"$in": ["enterprise"]}}` 或同时包含多个标签 `{"tags": {"$all": ["prod", "vip"]}}`。
- **对象数组同元素多条件匹配（`$elemMatch`）**：必须使用 **`"$elemMatch"`** 防止不同数组元素分别满足条件造成跨元素误命中。注意 `$elemMatch` 在普通 `json` 索引上属于内存过滤，前置条件应先命中高选择性索引列。

```json
POST /shop_lab/_find
{
  "selector": {
    "status": "PAID",
    "items": {
      "$elemMatch": {
        "qty": { "$gte": 4 },
        "unit_cents": { "$lt": 3000 }
      }
    }
  },
  "use_index": "ddoc-orders-status-created",
  "limit": 10
}
```

---

## 3. 正则与 Clouseau / Nouveau 全文检索 {#text}

跨库选型见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)：

- **正则避坑**：Mango 的 `"$regex"` 在无前缀索引约束时会触发全库扫描，仅建议配合高选择性索引前置条件做小范围二次过滤。
- **全文分词检索**：大规模全文、分词与相关性打分需配置集成 **Clouseau / Nouveau**（Apache Lucene 引擎扩展），通过 `/_design/<ddoc>/_nouveau/<index>` 端点执行检索：

```http
GET /shop_lab/_design/search/_nouveau/orders_text?q=status:PAID+AND+note:express&limit=10
```

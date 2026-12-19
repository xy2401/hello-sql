# 执行计划与索引核验

本页整理 Apache CouchDB 排查 Mango 慢查询、防止悄然回退全库扫描以及采集扫描产出比指标的标准命令。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测结果与执行计划见 [CouchDB 示例数据操作](../sample-data-ops)。

## 1. 静态预检 `/_explain` 与 `execution_stats` 实测 {#explain}

- **静态索引选择预检**：将 `/_find` 请求体原样发往 **`POST /<db>/_explain`**（不执行扫描），核验响应中的 `index.ddoc` 与 `index.name` 是否命中预期索引——**一旦看到 `"index": { "name": "_all_docs", "type": "special" }`，即代表退化成了全库主键硬扫**！
- **生产防退化守则**：在业务 `/_find` 请求中显式锁定 **`"use_index": "ddoc-name"`**，避免因选择器字段微调悄然回退到 `_all_docs`。
- **实测扫描指标采集**：在 `/_find` 请求体附加 **`"execution_stats": true`** 获取真实扫描量与服务端耗时：

```json
// 1. 静态预检索引命中情况（不执行实际扫描）
POST /shop_lab/_explain
{
  "selector": {
    "status": "PAID",
    "created_at": { "$lt": "2026-10-01T01:30:00Z" }
  },
  "sort": [
    { "status": "desc" },
    { "created_at": "desc" }
  ],
  "use_index": "ddoc-orders-status-created"
}
```

---

## 2. 核心监控指标与红线

在开启 `"execution_stats": true` 后的响应 `execution_stats` 字段中，重点核验以下三组指标：

1. **`total_keys_examined` vs `results_returned`**：扫描的索引键数远大于最终返回数，说明索引前缀选择性不足或存在大偏移 `skip`。
2. **`total_docs_examined` vs `results_returned`**：回表读取文档数远高于返回数，通常源于 `$elemMatch`、`$regex` 等内存过滤条件占比过大，需补充更靠前的索引字段。
3. **`execution_time_ms`**：服务端实测毫秒耗时；若响应同时包含 `warning` 字段提示未命中索引，必须立即补建匹配 `type: "json"` 索引并显式锁定 `use_index`。

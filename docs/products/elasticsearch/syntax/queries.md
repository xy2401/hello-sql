# 常用查询（Query DSL）

Elasticsearch 基于 Apache Lucene 倒排索引与列存（DocValues）处理只读检索请求（R）。本页聚焦空值索引规则、Mapping 大小写语义、游标深分页、半结构化对象数组以及通配/全文检索；写入与乐观锁见 [新增、更新、Upsert 与删除](./writes)，聚合与分组 Top-N 见 [聚合、关联边界与分组 Top-N](./analytics)。

## 1. 空值不入索引、Mapping 大小写与 `PIT + search_after` 深分页 {#pagination}

- **`null` 与空数组默认不入索引**：
  - JSON 字段值为 `null` 或空数组 `[]` 时，Lucene **默认不为其写入任何倒排词项或 DocValues**；查“字段非空且存在”用 `{"exists": {"field": "tag"}}`，查“字段为 `null` 或缺失”用 `bool.must_not` 包裹 `exists`。若业务确需显式索引空值，须在 Mapping 中为标量字段配置同类型的 `"null_value"`。
- **大小写混合语义**：`"type": "text"` 经标准分词器默认转为小写（不区分大小写，用于全文打分）；`"type": "keyword"` 保留原始字节串**严格区分大小写**（用于精确过滤、排序与聚合；需不区分大小写的精确匹配可在 `keyword` 上挂载 `lowercase` normalizer）。
- **10,000 条深分页红线与 `PIT + search_after`**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：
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

## 2. 半结构化对象数组 `nested` 与动态字段 `flattened` {#json}

对象数组与动态扩展属性的 Mapping 选型直接决定查询正确性与集群元数据安全（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）：

- **对象数组跨元素错配与 `nested`**：
  - 普通 JSON 对象数组在 Lucene 底层会被扁平化为多值数组（`grades.grade: [A, B]`、`grades.score: [20, 6]`），直接查 `grade=A AND score<=10` 会发生跨元素误命中！
  - **需要约束同一数组元素的多个属性时，Mapping 必须声明 `"type": "nested"` 并使用 `nested` 查询**（注意默认保护上限：单索引最多 50 个 `nested` 字段映射、单文档最多 10,000 个嵌套对象）。
- **防 Mapping 爆炸（`flattened`）**：
  - 面对不可预知的动态标签/扩展属性 JSON，为防止动态字段撑爆集群元数据引发 **Mapping Explosion**，应将该对象映射为 **`"type": "flattened"`**，既支持 `labels.env` 点路径精确匹配，又只占用单个字段映射槽位。

```json
// nested 查询：严格保证同一个 grades 元素同时满足 grade == 'A' 且 score <= 10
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
```

---

## 3. 通配符 `wildcard` 与 BM25 全文检索 {#text}

全文相关性打分与精确/通配过滤须严格区分字段类型与查询上下文（跨库选型见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）：

- **高基数前导通配用 `wildcard` 字段**：在日志消息、URL 或文件路径上跑前导通配 `*timeout*` 或正则，严禁扫普通 `keyword`，**应映射为专用的 `"type": "wildcard"` 字段**（基于 3-gram 倒排快速初筛 + Binary DocValues 精确复核）。
- **BM25 打分 vs `bool.filter` 缓存**：自然语言全文检索查 `text` 字段（`match` / `multi_match` 计算 BM25 相关性分），而状态、租户、时间等**不参与打分的精确过滤条件一律放进 `bool.filter`**（跳过算分并自动缓存 Roaring Bitmap）。

```json
// 全文相关性检索（match 放 must 算分）+ 精确条件与路径子串过滤（放 filter 跳过算分）
POST /app-logs/_search
{
  "size": 20,
  "query": {
    "bool": {
      "must": [
        { "multi_match": { "query": "connection timeout", "fields": ["title^2", "message"] } }
      ],
      "filter": [
        { "term": { "service.keyword": "checkout" } },
        { "wildcard": { "request_path": "*v2/orders*" } }
      ]
    }
  }
}
```

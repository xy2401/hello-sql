# 常用查询（Cypher `MATCH`）

Neo4j 基于免索引邻接（Index-Free Adjacency）架构实现极速多跳遍历，但查询起点的快速定位仍高度依赖索引锚点。本页聚焦只读查询（R）的空值语义、锚点索引与游标分页、列表属性过滤及三类文本索引分工；写入与 `MERGE` 见 [新增、更新、MERGE 与删除](./writes)，聚合与路径遍历见 [聚合、路径遍历与分组 Top-N](./analytics)。

## 1. 空值/属性缺失同义、Range 锚点索引与游标深分页 {#pagination}

- **`null` 即“属性不存在”**：在 Neo4j 属性图中，**节点/关系上不存在某属性与该属性为 `null` 完全等价**（`SET n.coupon = null` 会直接物理移除该属性！）。比较遵循三值逻辑（`n.coupon = null` 恒为 `null`，必须写 `n.coupon IS NULL` / `IS NOT NULL`）；空值排序在 `ASC` 时默认排在最后（`DESC` 时排在最前），字符串默认严格区分大小写。
- **索引锚点（Anchor Lookup）与游标翻页**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：图遍历只是“跳边快”，**找到起点节点依然必须靠索引**（`CREATE RANGE INDEX idx_order_status_ts FOR (o:Order) ON (o.status, o.createdAt, o.id)`）！深分页用复合排序键区间过滤替代大 `SKIP`：

```cypher
// 命中复合 Range 索引定位起点并执行确定性游标分页
MATCH (o:Order)
WHERE o.status = 'PAID'
  AND o.couponCode IS NULL
  AND (o.createdAt < '2026-10-01T01:30:00Z'
       OR (o.createdAt = '2026-10-01T01:30:00Z' AND o.id < 'ORD-018'))
RETURN o.id AS orderId, o.totalCents AS totalCents, o.createdAt AS createdAt
ORDER BY o.createdAt DESC, o.id DESC
LIMIT 6;
```

---

## 2. 列表属性与半结构化建模边界 {#json}

跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)：

- **仅支持同类型标量列表**：Neo4j 节点/关系属性仅允许存储基础标量及**同类型标量列表**（如 `['vip', 'enterprise']`），**不支持直接存储嵌套 JSON 对象或对象数组**。若业务需要表达“订单项数组”这类结构化子实体，应拆分为独立子标签节点（如 `(:Order)-[:CONTAINS]->(:OrderItem)`）而非塞入 JSON 字符串。
- **列表谓词函数**：对标量列表过滤可使用 `IN`、`ANY()`、`ALL()`、`NONE()`、`SINGLE()`：

```cypher
// 筛选标签列表包含 'vip' 且所有风险评分均低于 50 的账户
MATCH (a:Account)
WHERE 'vip' IN a.tags
  AND ALL(s IN a.riskScores WHERE s < 50)
RETURN a.id, a.tags;
```

---

## 3. `RANGE`、`TEXT` 与 `FULLTEXT` 索引分工 {#text}

Neo4j 5 / 2025 为不同字符串匹配模式提供三类专用索引（跨库选型见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）：

- **`RANGE` 索引**：负责精确等值、数值/时间区间与前缀匹配 **`STARTS WITH`**；
- **`TEXT` 索引**：专为字符串子串匹配 **`CONTAINS`** 与后缀匹配 **`ENDS WITH`** 加速；
- **`FULLTEXT` 索引**：基于 Apache Lucene，支持分词、多字段权重与模糊相关性评分，通过 **`CALL db.index.fulltext.queryNodes(...)`** 调用：

```cypher
// 1. 为子串/后缀匹配创建 TEXT 索引
CREATE TEXT INDEX idx_merchant_name_text FOR (m:Merchant) ON (m.name);

// 2. 基于 Lucene FULLTEXT 索引执行全文分词检索
CALL db.index.fulltext.queryNodes('merchantFulltextIdx', 'cloud~ AND payment')
YIELD node, score
RETURN node.id AS merchantId, node.name AS name, score
ORDER BY score DESC
LIMIT 10;
```

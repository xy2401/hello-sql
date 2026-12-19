# MapReduce 视图、关联与分组 Top-N

在 CouchDB 中，Mango `/_find` 仅面向在线条件检索，一切分组统计、时间分桶与跨文档高效读取均由 **Design Document 的 MapReduce 视图** 承担。执行计划核验见 [执行计划与索引核验](./explain)。

## 1. MapReduce Design View 增量预聚合与 `group_level` 多维上卷 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)：

- **为什么聚合不用 `/_find`**：Mango `/_find` 专注于在线文档检索，**本身不提供 `GROUP BY`、`SUM`、`AVG` 聚合阶段**！在 CouchDB 中，一切分组计数、求和、时间分桶都通过 **Design Document 的 MapReduce 视图** 实现——B+Tree 内部节点增量持久化预计算的 `_count` / `_sum` / `_stats` 值，查询时以 `O(log N)` 直接归并子树汇总值！
- **`group_level` 时间与多维层次上卷**：Map 函数发射复合数组键 `emit([category, year, month, day], total_cents)`，Reduce 声明内置原生 C/Erlang 聚合器 **`"_stats"`**（远快于自定义 JS Reduce 函数！），查询时通过 `group_level=1`（按品类）、`group_level=3`（按品类+年月）或 `startkey` / `endkey` 左闭右开区间读取：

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

## 2. 文档关系建模与“Linked Documents”单趟关联 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)：

- **无服务端任意跨集合 Join**：CouchDB 所有文档位于同一 Database 命名空间，通过 `"type"` 字段或复合主键前缀（如 `"cust:01"`、`"ord:cust:01:20261001:001"`）在 `_all_docs` 自然聚簇。
- **View Linked Documents 关联技巧**：在 Map 函数中发射 `emit(doc.customer_id, { "_id": doc.parent_customer_doc_id })`，查询视图时附带 **`?include_docs=true`** 即可单次 HTTP 请求取回关联的目标文档：

```javascript
// Design Document 中的 Linked Documents 视图定义
{
  "views": {
    "orders_with_customer": {
      "map": "function (doc) { if (doc.type === 'order') { emit(doc.customer_id, { _id: doc.parent_customer_doc_id }); } }"
    }
  }
}
// 单趟取回关联客户文档：GET /shop_lab/_design/analytics/_view/orders_with_customer?key="cust:01"&include_docs=true
```

---

## 3. 复合视图键与分组区间 Top-N {#window}

CouchDB 不提供运行时窗口函数，分组取前 N 条通过预建有序复合键视图实现（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）：

- 构建复合视图键 **`[category, revenue_cents]`**（Map 中发射 `emit([doc.category, doc.revenue_cents], doc.product_id)`）；
- 查询时利用 **`descending=true`** 配合上界通配空对象 `{}`（在 CouchDB 排序规则中 `{}` 排在所有标量与数组之后）定位单品类 Top-N：

```http
GET /shop_lab/_design/analytics/_view/by_category_revenue?descending=true&startkey=["storage",{}]&endkey=["storage",0]&limit=2
```

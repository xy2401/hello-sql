# 执行计划与索引核验

本页整理 MongoDB 排查慢查询与核验索引命中的标准命令、关键统计指标与写操作安全边界。

- **跨库对照**：[执行计划与调优红线](/matrix/sql-dialects/explain)
- **Docker 实测工作台**：[MongoDB 示例数据操作（执行计划视图）](../sample-data-ops?example=01-list-movies&view=plan)
- **Docker 采集源码**：[hello-docker · compose/mongo-samples](https://github.com/xy2401/hello-docker/tree/main/compose/mongo-samples)

## 1. 三种 `explain` 模式 {#explain}

- **`'queryPlanner'`（默认，不执行取数）**：仅返回优化器选出的 `winningPlan` 与淘汰的 `rejectedPlans`（目前未单独采集，其结构已包含在下方 `'executionStats'` 实测 JSON 的 `queryPlanner` 段中）。
- **`'executionStats'`（黄金实测命令 · 已有 10 条 Docker 实测）**：真实执行获选计划，返回 `executionTimeMillis`、`nReturned`、`totalKeysExamined` 与 `totalDocsExamined`。
- **`'allPlansExecution'`（暂无独立 Docker 实测）**：同时试跑备选计划，适合在多索引竞争场景下排查优化器为何选错索引。

::: tip 写操作 `explain` 不会修改数据
与 PostgreSQL / MySQL 的 `EXPLAIN ANALYZE` 不同，MongoDB 对 `update`、`delete`、`findAndModify` 调用 `.explain('executionStats')` **仅模拟评估执行计划，不会真正落盘修改数据**。
:::

```javascript
// 1. 剖析单集合查询与排序
db.movies.find({ year: 2015 })
  .sort({ 'imdb.rating': -1, _id: -1 })
  .limit(10)
  .explain('executionStats');

// 2. 剖析聚合管道（确认前端 $match / $sort 是否成功下推为 IXSCAN）
db.movies.explain('executionStats').aggregate([
  { $match: { year: { $gte: 2010 } } },
  { $group: { _id: '$year', count: { $sum: 1 } } }
]);
```

### 核对集合索引定义 {#indexes}

用 `db.movies.getIndexes()` [列出集合索引](../sample-data-ops?example=18-list-indexes)，对照每项的 `name` 和 `key`。再看[创建文本索引的案例](../sample-data-ops?example=19-text-index)，比较 `createIndex()` 返回的名称和索引列表。确认索引存在后，仍要用查询的执行计划检查它是否被采用。

---

## 2. 核心诊断指标与 Docker 实测对照

点击下方链接可直接跳转到容器实测工作台的 **「执行计划」** 标签页核对真实 JSON 计划：

1. **全表扫描 + 内存排序警报（`COLLSCAN` + `SORT`）**：
   - 未建二级索引时会出现全表扫描与阻塞式内存排序。
   - Docker 实测对照：[电影筛选排序分页（`COLLSCAN → SORT`，扫描 21,349 文档）](../sample-data-ops?example=01-list-movies&view=plan) · [年份统计聚合（`COLLSCAN → $group`）](../sample-data-ops?example=13-year-report&view=plan)。
2. **主键与索引命中（`EXPRESS_IXSCAN` / `IXSCAN`）**：
   - 正常点查应命中索引扫描，大幅压低 `totalKeysExamined` 与 `totalDocsExamined`。
   - Docker 实测对照：[按 `_id` 点查（`EXPRESS_IXSCAN(_id_)`，1 键 / 1 文档）](../sample-data-ops?example=03-find-movie&view=plan) · [全文索引查询（`IXSCAN(text_search_index) → FETCH`）](../sample-data-ops?example=11-text-search&view=plan)。
3. **跨集合关联与多阶段管道（`stages` / `EQ_LOOKUP`）**：
   - 核验前端 `$match` 是否下推到索引扫描，以及 `$lookup` 关联阶段的扫描放大倍数。
   - Docker 实测对照：[电影最新评论联结（`IXSCAN(_id_) → EQ_LOOKUP`）](../sample-data-ops?example=12-comments-report&view=plan) · [按 ID 批量补全（`IXSCAN(_id_)`，4 键 / 3 文档）](../sample-data-ops?example=17-vector-hydration&view=plan)。
4. **覆盖索引与峰值内存**：
   - 当 **`totalDocsExamined == 0` 且计划树中无 `FETCH` 阶段**（出现 `PROJECTION_COVERED`）时，说明命中覆盖索引零回表；MongoDB 8.3+ 新增 `peakTrackedMemBytes` 字段可直接核对聚合/排序峰值内存。

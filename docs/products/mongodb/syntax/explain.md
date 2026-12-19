# 执行计划与索引核验

本页整理 MongoDB 排查慢查询与核验索引命中的标准命令、关键统计指标与写操作安全边界。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测计划与耗时见 [MongoDB 示例数据操作](../sample-data-ops)。

## 1. 三种 `explain` 模式 {#explain}

- **`'queryPlanner'`（默认，不执行取数）**：仅返回优化器选出的 `winningPlan` 与淘汰的 `rejectedPlans`。
- **`'executionStats'`（黄金实测命令）**：真实执行获选计划，返回 `executionTimeMillis`、`nReturned`、`totalKeysExamined` 与 `totalDocsExamined`。
- **`'allPlansExecution'`**：同时试跑备选计划，适合排查优化器选错索引的原因。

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

---

## 2. 核心诊断指标与红线

1. **扫描阶段**：优先看到 `IXSCAN` 或 `EXPRESS_IXSCAN`；出现全表扫描 `COLLSCAN` 属于高危信号。
2. **覆盖索引（Covered Query）**：当 **`totalDocsExamined == 0` 且计划树中没有 `FETCH` 阶段**（出现 `PROJECTION_COVERED`）时，说明查询完全由索引直接返回，零回表。
3. **扫描产出比（选择性）**：对比 `totalKeysExamined`、`totalDocsExamined` 与 `nReturned`；若扫描数远大于返回数，说明复合索引顺序违背 ESR（等值 → 排序 → 范围）或缺少过滤列。
4. **内存排序与峰值内存**：排查 `winningPlan` 中是否出现阻塞式内存 **`SORT`**（说明索引顺序未能覆盖排序键）；MongoDB 8.3+ 新增 `peakTrackedMemBytes` 字段，可直接核对聚合/排序阶段的峰值内存占用。

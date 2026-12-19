# MongoDB 常用查询与聚合语法

本节按日常业务任务整理 **MongoDB Query Language (MQL)** 与 **Aggregation Pipeline** 的高频写法、边界陷阱和索引配合要点，作为可持续按场景查阅的实用手册。

- 想对照 PostgreSQL、MySQL、DuckDB、ClickHouse、Elasticsearch 等数据库的等价实现，请查阅 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)。
- 想直接浏览容器内针对 MFlix 真实数据集采集的语句、返回文档、耗时与执行计划，请前往 [示例数据操作](../sample-data-ops)（本地导入方法见 [示例数据](../sample-data)）。

## 按任务速查 {#quick-reference}

| 常见任务 | 推荐写法 / 操作符 | 手册章节 | 跨库对照 |
| :--- | :--- | :--- | :--- |
| 条件筛选、内嵌点路径与投影 | `find(filter, projection)` | [筛选、投影与空值语义](./mql#filter) | [筛选与游标分页](/matrix/sql-dialects#pagination) |
| 区分字段为 `null` 与字段缺失 | `$exists: false`、`$type: 10`（聚合表达式内用 `$type: 'missing'`） | [筛选、投影与空值语义](./mql#filter) | [空值安全比较](/matrix/sql-dialects#pagination) |
| 比较、集合与字段间表达式 | `$gte` / `$in` / `$or` / `$expr` | [比较、逻辑与表达式操作符](./mql#operators) | [能力总览矩阵](/matrix/sql-dialects#capability-matrix) |
| 稳定排序与深翻页（避免大 `skip`） | 排序尾部补 `_id` + `$or` 游标（`SORT_MERGE`） | [排序与游标分页](./mql#pagination) | [偏移分页 vs 游标分页](/matrix/sql-dialects#pagination) |
| 数组包含与**同一元素**多条件匹配 | `$all` / `$size` / `$elemMatch`（Multikey 限单数组列） | [数组与嵌套对象查询](./mql#arrays) | [JSON 与数组元素匹配](/matrix/sql-dialects#json-arrays) |
| 前缀匹配与全文检索排序 | `/^prefix/`（不感知 Collation）、`$text`、Lucene `$search` | [正则与全文检索](./mql#text) | [模糊匹配与全文检索](/matrix/sql-dialects#text-search) |
| 时间区间筛选（左闭右开） | `Date` 字段 `$gte` + `$lt` | [时间范围查询](./mql#time-range) | [聚合分组与区间分桶](/matrix/sql-dialects#group-vs-bucket) |
| 局部更新、幂等 Upsert 与并发重试 | `updateOne` / `findOneAndUpdate` + 唯一索引 + `E11000` 重试 | [更新与幂等写入（Upsert）](./mql#write-upsert) | [幂等写入与返回行](/matrix/sql-dialects#upsert) |
| 分组统计与条件计数 | `$match` → `$group`（`$sum` / `$cond`） | [分组统计与条件聚合](./aggregation#group) | [聚合分组与区间分桶](/matrix/sql-dialects#group-vs-bucket) |
| 数组展开做元素级汇总 | `$unwind`（`preserveNullAndEmptyArrays`） | [数组展开 `$unwind`](./aggregation#unwind) | [JSON 与数组元素匹配](/matrix/sql-dialects#json-arrays) |
| 连续数值 / 时间区间分桶与补零插值 | `$bucket`（必配 `default`）、`$bucketAuto`、`$densify` + `$fill` | [区间分桶 `$bucket` 与 `$bucketAuto`](./aggregation#bucket) | [聚合分组与区间分桶](/matrix/sql-dialects#group-vs-bucket) |
| 跨集合受控关联与层级递归遍历 | 带 `pipeline` 的 `$lookup`、`$graphLookup` | [跨集合关联 `$lookup`](./aggregation#lookup) | [关联、子查询与递归 CTE](/matrix/sql-dialects#joins-cte) |
| 按时区截断的日 / 小时报表 | `$dateTrunc`（显式 `timezone`） | [按时间粒度统计 `$dateTrunc`](./aggregation#daily) | [聚合分组与区间分桶](/matrix/sql-dialects#group-vs-bucket) |
| 分组 Top-N、滑动窗口与前向填充 | `$topN`、`$setWindowFields`（`$locf` + 下游 `$sort`） | [窗口计算与分组 Top-N](./aggregation#window) | [窗口函数与分组 Top-N](/matrix/sql-dialects#window-topn) |

## MQL 与聚合管道的选择边界

1. **单集合文档筛选、投影、游标翻页与单文档原子更新**：优先使用 [`find` / `updateOne` / `findOneAndUpdate`](./mql)，语法直接且往返开销最小。
2. **多阶段转换、分组汇总、区间分桶、跨集合关联或窗口计算**：使用 [`aggregate([...])`](./aggregation)，并将高选择性的 `$match` 与 `$sort` 放在管道最前端以复用集合索引。
3. **执行计划核验**：不执行取数仅看逻辑计划用 `.explain('queryPlanner')`；上线前核对真实扫描代价用 `.explain('executionStats')`（写操作调用 `explain()` 不会真正修改数据），确认 `winningPlan` 是否命中 `IXSCAN` / 覆盖索引（`totalDocsExamined == 0` 且无 `FETCH`）以及 `nReturned` 比例（对照见 [跨库执行计划排查](/matrix/sql-dialects#explain) 与 [示例数据操作](../sample-data-ops)）。

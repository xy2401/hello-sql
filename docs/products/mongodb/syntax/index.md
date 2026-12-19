# MongoDB 常用查询与聚合语法

如果你熟悉标准 SQL，本页提供 **SQL → MongoDB 的全局思维映射**，并直接串联到左侧 4 篇详述手册与 Docker 实测工作台（点击「实测」即可直达对应案例的真实返回文档、耗时与执行计划）。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测工作台**：[MongoDB 示例数据操作](../sample-data-ops)（本地导入见 [示例数据](../sample-data)）

---

## 1. API 选型边界

- **单集合点查、过滤、排序、游标翻页** → [`find()` / `findOne()`](./queries)（往返开销最小）
- **新增、局部原子修改、幂等 Upsert、删除** → [`insertOne` / `updateOne` / `findOneAndUpdate` / `deleteOne`](./writes)（避免整文档覆盖）
- **多阶段转换、分组计数、区间分桶、跨集合关联、窗口计算** → [`aggregate([...])`](./analytics)（高选择性 `$match` / `$sort` 务必前置）
- **上线前核验索引命中、扫描键数与覆盖索引** → [`.explain('executionStats')`](./explain)（写操作调用不落盘修改数据）

---

## 2. SQL ↔ MongoDB 思维映射词典

### 查 · 筛选、排序与检索（[完整写法](./queries)）
- **`WHERE` + `SELECT col1, col2`** → `find(filter, projection)`：内嵌字段用引号点路径（`'imdb.rating'`）；普通投影不可混用 `1` 和 `0`，仅 `_id: 0` 例外 · [详写](./queries#filter) · [实测](../sample-data-ops?example=01-list-movies) · [跨库](/matrix/sql-dialects/pagination)
- **`IS NULL` vs 字段缺失** → `{ f: { $type: 10 } }` / `{ f: { $exists: false } }`：`{ f: null }` 会**同时命中** `null` 与缺失；聚合内不支持 `$exists`，须用 `$type: 'missing'` · [详写](./queries#filter)
- **`SELECT DISTINCT col`** → `distinct('field')`：返回去重值数组；高基数大表慎用 · [实测](../sample-data-ops?example=02-distinct-genres)
- **`ORDER BY ... OFFSET / Keyset 分页`** → `sort({ k: -1, _id: -1 })` + `$or` 游标：复合索引遵循 **ESR（等值 → 排序 → 范围）**，深分页用 `$or` 触发 `SORT_MERGE` · [详写](./queries#pagination) · [跨库](/matrix/sql-dialects/pagination)
- **`JSONB @?` / 数组同元素多条件** → `$elemMatch`：不用 `$elemMatch` 会跨元素误匹配；单复合索引最多含 1 个数组字段 · [详写](./queries#arrays) · [跨库](/matrix/sql-dialects/json-arrays)
- **`LIKE` / `FULLTEXT` 全文检索** → `/^prefix/`、`$text`、Lucene `$search`：`$regex` 不感知 Collation；`$text` 每集合限 1 个，中文与复杂检索主推 `$search` · [详写](./queries#text) · [实测](../sample-data-ops?example=11-text-search) · [跨库](/matrix/sql-dialects/text-search)

### 写 · 新增、更新、Upsert 与删除（[完整写法](./writes)）
- **`INSERT` / 批量插入** → `insertOne` / `insertMany(..., { ordered: false })`：无序写入避免单条冲突阻断整批 · [详写](./writes#insert) · [实测](../sample-data-ops?example=05-insert-many)
- **`UPDATE ... SET` / JSON 局部修改** → `updateOne` / `updateMany`（`$set` / `$inc` / `$addToSet` / `$push` + `$slice`）：数组追加配 `$slice` 防止突破 16MB 文档上限 · [详写](./writes#update) · [实测](../sample-data-ops?example=06-update-one)
- **`ON CONFLICT DO UPDATE ... RETURNING`** → `updateOne(..., { upsert: true })` / `findOneAndUpdate(..., { returnDocument: 'after' })`：必须建唯一索引兜底，并捕获 **`E11000`** 重试 1 次 · [详写](./writes#upsert) · [跨库](/matrix/sql-dialects/upsert)
- **`DELETE ... RETURNING` / 定时清理** → `findOneAndDelete` / **TTL 索引**：整表清空用 `drop()` 替代 `deleteMany({})`；按时间过期交由 TTL 索引后台清理 · [详写](./writes#delete) · [实测](../sample-data-ops?example=10-find-one-and-delete)

### 析 · 聚合、分桶、关联与窗口（[完整写法](./analytics)）
- **`GROUP BY` + `FILTER (WHERE ...)`** → `$group` + `$sum: { $cond: [...] }`：无原生 HLL，百万级高基数去重忌用 `$addToSet` 爆 100MB 内存，应改两级 `$group` · [详写](./analytics#group) · [实测](../sample-data-ops?example=13-year-report) · [跨库](/matrix/sql-dialects/aggregation)
- **`LEFT JOIN UNNEST(arr)`** → `$unwind`（`preserveNullAndEmptyArrays: true`）：不加该选项会静默丢弃空数组父文档 · [详写](./analytics#unwind) · [实测](../sample-data-ops?example=14-director-report)
- **`width_bucket` / `date_bin` + 补零** → `$bucket` / `$bucketAuto` / `$dateTrunc` + `$densify` + `$fill`：`$bucket` 缺 `default` 遇越界直接报错；`$densify` 默认限 50 万条 · [详写](./analytics#bucket) · [跨库](/matrix/sql-dialects/aggregation)
- **`LEFT JOIN` / 递归 CTE** → 受控 `$lookup`（`let` + `pipeline`）/ `$graphLookup`：子管道内先过滤与 `$limit`，防止父文档超 16MB · [详写](./analytics#lookup) · [实测](../sample-data-ops?example=12-comments-report) · [跨库](/matrix/sql-dialects/joins-cte)
- **`ROW_NUMBER() OVER` / `QUALIFY` / `IGNORE NULLS`** → `$group` + `$topN` / `$setWindowFields`（`$locf`）：`$setWindowFields` 不保序，下游须显式 `$sort` · [详写](./analytics#window) · [跨库](/matrix/sql-dialects/window-topn)

### 调 · 执行计划与索引核验（[完整写法](./explain)）
- **`EXPLAIN` / `EXPLAIN (ANALYZE, BUFFERS)`** → `.explain('queryPlanner')` / `.explain('executionStats')`：核验 `IXSCAN`、覆盖索引（`totalDocsExamined == 0` 且无 `FETCH`）与无内存 `SORT` · [详写](./explain#explain) · [实测计划](../sample-data-ops?example=01-list-movies&view=plan) · [跨库](/matrix/sql-dialects/explain)
- **`SHOW INDEXES`** → `getIndexes()` · [实测](../sample-data-ops?example=18-list-indexes)

---

## 3. 版本能力分水岭

生产集群选型或编写聚合语句前，快速核对以下最低版本门槛：
- **MongoDB 5.0+**：`$dateTrunc`（时区时间截断）、`$setWindowFields`（窗口函数）。
- **MongoDB 5.1+**：`$densify`（空桶补点）、`$graphLookup` 支持分片集合。
- **MongoDB 5.2+**：`$topN` / `$bottomN`（分组 Top-N 累加器）、`$locf`（前向填充）。
- **MongoDB 5.3+**：`$fill`（固定值补零、`$locf`、`$linearFill` 线性插值）。
- **MongoDB 8.3+**：`explain('executionStats')` 新增 `peakTrackedMemBytes` 峰值内存诊断指标。

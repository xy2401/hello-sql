# MongoDB 常用查询与聚合语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，整理 **MongoDB Query Language (MQL)** 与 **Aggregation Pipeline** 的高频写法、边界陷阱与索引配合要点，便于持续按场景积累。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测计划与耗时**：[MongoDB 示例数据操作](../sample-data-ops)（本地导入方法见 [示例数据](../sample-data)）

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（MQL · R）</h3><p>点路径投影、null 与字段缺失区分、ESR 排序与游标分页、$elemMatch 数组匹配、正则/全文与时间范围。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>insertOne/insertMany、$set/$inc/$push/$addToSet 局部更新、幂等 Upsert 与 E11000 重试、安全删除。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合管道、分桶与窗口</h3><p>$group 条件聚合、$unwind、$bucket/$bucketAuto 与 $densify 补零、$lookup/$graphLookup、$dateTrunc 与 $topN。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与索引核验</h3><p>explain('queryPlanner') vs 'executionStats'、COLLSCAN 与覆盖索引判断、MongoDB 8.3+ 峰值内存指标。</p></a></article>
</div>

---

## 按任务快速定位

- **条件筛选、内嵌点路径、投影与 `null`/缺失区分**：[筛选、投影与空值语义](./queries#filter) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **比较、集合与同文档跨字段 `$expr` 过滤**：[比较、逻辑与表达式操作符](./queries#operators) · 跨库对照：[跨库查询总览](/matrix/sql-dialects/)
- **稳定排序、ESR 索引顺序与 `$or` 游标深翻页**：[排序与游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **数组包含与同元素多条件 `$elemMatch`**：[数组与嵌套对象查询](./queries#arrays) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **前缀正则、传统 `$text` 与 Lucene `$search`**：[正则与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **业务 `Date` 左闭右开时间区间筛选**：[时间范围查询](./queries#time-range) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **批量新增、局部原子更新、Upsert 与安全删除**：[新增、更新、Upsert 与删除](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **分组统计、条件计数与高基数去重**：[分组统计与条件聚合](./analytics#group) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **数组展开 `$unwind`、区间分桶 `$bucket` 与 `$densify` 补零**：[数组展开](./analytics#unwind) · [区间分桶](./analytics#bucket) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **受控 `$lookup` 关联、`$graphLookup` 递归、`$dateTrunc` 与 `$topN` 窗口**：[跨集合关联](./analytics#lookup) · [窗口与 Top-N](./analytics#window) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **执行计划核验与覆盖索引确认**：[执行计划与索引核验](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

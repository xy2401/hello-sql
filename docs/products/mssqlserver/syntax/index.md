# SQL Server (T-SQL) 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 Microsoft SQL Server（重点覆盖 **SQL Server 2019、2022 与 2025 17.x** 新特性）在 T-SQL 日常开发中的高频实用写法、并发陷阱与 `logical reads` 调优要点。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测计划与逻辑读**：[SQL Server 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>IS NOT DISTINCT FROM、OR 游标分页、OPENJSON、2025 原生 json 索引与 REGEXP_LIKE。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>OUTPUT INSERTED/DELETED、2025 json.modify、MERGE WITH (HOLDLOCK) 与分批 DELETE TOP。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>APPROX_COUNT_DISTINCT、DATE_BUCKET 与 GENERATE_SERIES、OUTER APPLY、MAXRECURSION 与 IGNORE NULLS。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>SET STATISTICS IO/TIME/XML、logical reads、Key Lookup 消除与 TempDB Spill 排查。</p></a></article>
</div>

---

## 按任务快速定位

- **空值排序、排序规则与 `OR` 游标深翻页**：[空值语义与多区间 `Index Seek` 游标](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **展开 JSON 数组与 2025 原生 `json` 索引**：[`OPENJSON` 与 `CREATE JSON INDEX`](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **2025 `REGEXP_LIKE` 大小写规则与全文检索**：[正则与 Full-Text Search 约束](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增、局部更新与防锁升级分批删除**：[新增、`OUTPUT` 与 `DELETE TOP`](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **高并发安全 `MERGE` 与 `$action` 返回**：[`MERGE WITH (HOLDLOCK)` 与 `OUTPUT`](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **HLL 近似去重、`DATE_BUCKET` 与空桶补零**：[`APPROX_COUNT_DISTINCT` 与 `GENERATE_SERIES`](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`OUTER APPLY` 横向关联与递归深度红线**：[`APPLY` 与 `MAXRECURSION`](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **窗口 `RANGE` 限制与 2022+ `IGNORE NULLS`**：[窗口帧边界与 LOCF 前向填充](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **逻辑读调优、覆盖索引与 Memory Grant 排查**：[`STATISTICS IO` 与 `SHOWPLAN_XML`](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

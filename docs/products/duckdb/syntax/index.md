# DuckDB 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 DuckDB（覆盖 **DuckDB 1.4 ～ 2.0** 演进边界）在嵌入式列式分析（OLAP）中的高频实用写法、三值逻辑与排序差异以及向量化优化要点。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **实测向量化算子树与耗时**：[DuckDB 示例数据操作](../sample-data-ops)
- **浏览器在线试跑**：[DuckDB-Wasm 浏览器实验台](/playground/duckdb)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>升降序均 NULLS LAST、列表 IN 三值差异、JSON 与 LIST/STRUCT Lambda 过滤、向量化文本与 FTS。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>批量写入与 Parquet/CSV 导出导入、UPDATE FROM、ON CONFLICT、MERGE RETURNING merge_action 与安全删除。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>GROUP BY ALL、FILTER、approx_count_distinct、time_bucket 补零、ASOF JOIN、QUALIFY 与 fill() 线性插值。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN ANALYZE、JSON Profiling、Zonemap 列裁剪与下推、Hash Join 构建侧与防落盘要点。</p></a></article>
</div>

---

## 按任务快速定位

- **筛选、升降序 `NULLS LAST` 与列表三值语义**：[空值排序、列表 `IN` 与行值游标](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **JSON 提取与 `LIST` / `STRUCT` Lambda 匹配**：[嵌套类型、`UNNEST` 与 Lambda 高阶函数](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **向量化子串、正则与 BM25 全文索引**：[`ILIKE`、`contains()` 与 `fts` 扩展](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增、关联更新与安全删除**：[批量写入、`UPDATE FROM` 与安全删除](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **幂等 Upsert 与 `MERGE ... RETURNING merge_action`**：[`ON CONFLICT` 与 `MERGE` 变更审计](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **单趟条件聚合、HLL 去重与 `time_bucket` 补零**：[`GROUP BY ALL`、`FILTER` 与 `time_bucket`](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **横向子查询、`ASOF JOIN` 与同表别名规则**：[`LATERAL`、`ASOF JOIN` 与 `DISTINCT ON`](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`QUALIFY` 分组 Top-N、`IGNORE NULLS` 与 `fill()` 插值**：[`QUALIFY` 与窗口填充/插值](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **向量化算子树剖析、Zonemap 下推与防落盘**：[`EXPLAIN ANALYZE` 与诊断重点](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

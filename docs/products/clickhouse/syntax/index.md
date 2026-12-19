# ClickHouse 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，结合 **ClickHouse 24.8 LTS ～ 26.3 LTS** 的关键演进，系统整理稀疏主键索引、非事务异步合并、JOIN 内存方向、高阶数组函数与防 OOM 调优守则。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测计划与颗粒剪枝**：[ClickHouse 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>Nullable 掩码代价、稀疏主键元组分页、25.3+ 列式 JSON 与数组高阶函数、26.2+ GA 倒排 text 索引。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>大批量 INSERT、ReplacingMergeTree 幂等去重与 argMax/FINAL、轻量 DELETE 与异步 Mutation 红线。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>-If 组合子、uniq HLL 防 OOM、WITH FILL INTERPOLATE、JOIN 三大铁律、ASOF JOIN 与 LIMIT n BY。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN PLAN indexes = 1、25.9+ 静态剪枝核验参数、EXPLAIN PIPELINE 与 system.query_log 排障。</p></a></article>
</div>

---

## 按任务快速定位

- **筛选、`Nullable` 掩码代价与稀疏主键游标分页**：[空值排序、`Nullable` 与元组分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **25.3+ 列式 `JSON`、`LEFT ARRAY JOIN` 与 `arrayExists`**：[列式 JSON 与数组高阶匹配](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **26.2+ GA 倒排 `text` 索引与词项过滤**：[`text` 索引与 `hasAllTokens`](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **大批量写入、轻量删除与 Mutation 红线**：[批量 `INSERT`、轻量 `DELETE` 与 `ALTER UPDATE`](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **无行锁幂等去重（`ReplacingMergeTree` + `argMax` / `FINAL`）**：[版本列幂等去重与查询一致模式](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **`-If` 条件聚合、`uniq` 防 OOM 与 `WITH FILL` 补零**：[组合子、HLL 去重与原生 `WITH FILL`](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **JOIN 内存方向、`join_use_nulls`、`GLOBAL JOIN` 与 `ASOF JOIN`**：[JOIN 三大铁律与时序关联](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`LIMIT n BY` 分组 Top-N 与窗口偏移函数**：[`LIMIT n BY`、`QUALIFY` 与 `lagInFrame`](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **Granules 剪枝核验、25.9+ 设置与 `system.query_log`**：[`EXPLAIN PLAN indexes = 1` 与慢查指纹](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

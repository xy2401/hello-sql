# MariaDB 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 MariaDB（重点覆盖 **10.5 ～ 11.8 LTS** 与 MySQL 的核心语法分叉）在标准分页、JSON 文本存储、`RETURNING`、虚拟序列引擎与 `ANALYZE FORMAT=JSON` 中的高频写法与避坑要点。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **MySQL 语法对照**：[MySQL 8.4 常用查询与调优语法](/products/mysql/syntax/)
- **容器实测计划与耗时**：[MariaDB 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>uca1400_ai_ci、ANSI FETCH WITH TIES、行值游标、JSON_VALUE 虚拟列索引与 Mroonga 全文。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>INSERT / DELETE 原生 RETURNING、UPDATE 限制、Upsert + RETURNING 与分批清理。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>CASE 条件聚合、内置虚拟序列 seq_0_to_N 补零、关联下推与递归扩宽、窗口 Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>独立动词 ANALYZE FORMAT=JSON、r_rows / r_filtered / r_total_time_ms 与写操作回滚红线。</p></a></article>
</div>

---

## 按任务快速定位

- **空值排序、`FETCH WITH TIES` 与深翻页**：[空值语义、ANSI 分页与行值游标](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **JSON 文本别名差异、虚拟列索引与 `JSON_TABLE`**：[`JSON_VALUE` 与 `JSON_TABLE` 展开](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **InnoDB / Mroonga 全文检索插件核实**：[全文检索与中文插件核查](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增 `RETURNING`、更新与安全删除**：[新增、更新与 `DELETE RETURNING`](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **幂等 Upsert 直接附带 `RETURNING`**：[`ON DUPLICATE KEY UPDATE ... RETURNING`](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **条件计数与 `seq_0_to_N` 虚拟序列补零**：[`CASE` 聚合与序列引擎补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **关联派生表下推与递归 CTE 锚点扩宽**：[关联限制与递归防截断](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **分组 Top-N 与 `LAST_VALUE` 默认帧**：[`ROW_NUMBER()` 与窗口帧边界](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **真实执行剖析与 `r_rows` 诊断信号**：[`ANALYZE FORMAT=JSON` 黄金命令](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

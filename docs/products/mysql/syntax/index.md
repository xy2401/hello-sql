# MySQL 8.4 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 MySQL 8.0 / 8.4 LTS（InnoDB 引擎）的高频实用写法、边界陷阱与优化器配合要点，便于持续按场景积累。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **MariaDB 语法分叉**：[MariaDB 常用查询与调优语法](/products/mariadb/syntax/)
- **容器实测计划与耗时**：[MySQL 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>NULL 排序与 &lt;=&gt;、utf8mb4_0900_ai_ci、游标与延迟关联分页、JSON 多值索引与 ngram 中文全文。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>批量 INSERT、InnoDB JSON 原地局部更新、8.4 行别名 Upsert 与分批 LIMIT 删除。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>CASE 条件聚合、递归时间轴补零、LEFT JOIN 退化陷阱、LATERAL、递归锚点扩宽与分组 Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN ANALYZE、type / key_len / Extra 诊断信号与 Performance Schema Top SQL 排查。</p></a></article>
</div>

---

## 按任务快速定位

- **筛选、空值排序、排序规则与深翻页**：[空值语义、行值游标与延迟关联](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **展开 JSON 数组与多值索引检索**：[JSON_TABLE 与 Multi-Valued Index](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **前缀匹配与中文 `ngram` 全文检索**：[InnoDB FULLTEXT 与 `WITH PARSER ngram`](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增、JSON 原地局部更新与分批删除**：[新增、局部更新与安全删除](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **MySQL 8.4 行别名 Upsert 与自增跳号边界**：[`ON DUPLICATE KEY UPDATE` 与受影响行数](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **条件计数、时间分桶与空桶补零**：[`CASE` 条件聚合与递归时间轴补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`FULL JOIN` 模拟、`LATERAL` 与递归锚点扩宽**：[关联陷阱、CTE 控制与递归防截断](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **分组 Top-N 与窗口默认帧陷阱**：[`ROW_NUMBER()` 派生表与窗口帧边界](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **慢查询剖析、`key_len` 核验与全局 Top SQL**：[`EXPLAIN ANALYZE` 与 Performance Schema](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

# SQLite 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，系统整理 SQLite（重点覆盖 **3.30 ～ 3.53** 现代特性）的高频实用写法、动态类型亲和性边界、`INSERT OR REPLACE` 陷阱与 `FTS5` 检索要点。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测计划与耗时**：[SQLite 示例数据操作](../sample-data-ops)
- **浏览器在线试跑**：[SQLite WASM 浏览器实验台](/playground/sqlite)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>NULLS FIRST/LAST 与 IS、LIKE/GLOB 大小写规则、行值游标、3.45+ JSONB 与 FTS5 trigram。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>INSERT/UPDATE/DELETE RETURNING、JSONB 更新、禁用 INSERT OR REPLACE 与 ON CONFLICT。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>FILTER 条件聚合、Unix 时间戳分桶补零、FULL JOIN、instr 递归防环与 GROUPS 窗口帧。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>EXPLAIN QUERY PLAN vs VDBE 字节码、COVERING INDEX 与 TEMP B-TREE 诊断信号。</p></a></article>
</div>

---

## 按任务快速定位

- **空值排序、大小写规则与行值游标**：[空值语义、`LIKE`/`GLOB` 与游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **JSON 提取、`json_each` 与 3.45+ `JSONB`**：[`JSONB` 存储与数组展开](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **前缀 `COLLATE NOCASE` 与 FTS5 `trigram` 中文检索**：[前缀索引与 FTS5 三元组检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增、局部更新与安全分批删除**：[新增、`RETURNING` 与分批删除](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **幂等 Upsert 与禁用 `INSERT OR REPLACE` 红线**：[`ON CONFLICT DO UPDATE` 与级联删除陷阱](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **`FILTER` 条件聚合与时间戳统一分桶补零**：[`FILTER` 与递归时间轴补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`FULL JOIN`、`LATERAL` 限制与手动递归防环**：[关联边界与 `instr` 防环 CTE](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **完整窗口帧（含 `GROUPS`/`EXCLUDE`）与 Top-N**：[窗口帧与分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **排查索引命中与避免误读 VDBE 字节码**：[`EXPLAIN QUERY PLAN` 黄金命令](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

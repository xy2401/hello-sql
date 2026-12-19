# Neo4j (Cypher) 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，整理 **Neo4j（实测 2025.08）** 原生属性图数据库与 **Cypher**（及 ISO GQL 标准演进语法）的高频写法、图遍历防爆红线与 `PROFILE`（`DbHits`）调优规范。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测结果与 `PROFILE` 计划**：[Neo4j 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（Cypher MATCH · R）</h3><p>null 与属性缺失同义、Range 锚点索引与游标深分页、标量列表过滤与 RANGE/TEXT/FULLTEXT 三类索引分工。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新、MERGE 与删除（CUD）</h3><p>CREATE 与 UNWIND 批写、SET += 局部更新、MERGE 拆点建边防重铁律与 DETACH DELETE 分批清理。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、路径遍历与分组 Top-N</h3><p>隐式 GROUP BY 机制、UNWIND range 空桶补零、OPTIONAL MATCH 防笛卡尔积、有界最短路径与 CALL {} Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与 DbHits 调优</h3><p>EXPLAIN vs PROFILE 实测、紧盯 DbHits 与三大高危算子（NodeByLabelScan、CartesianProduct、Eager）。</p></a></article>
</div>

---

## 按任务快速定位

- **`null`/缺失同义、Range 锚点索引与游标深分页**：[空值语义、锚点索引与游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **标量列表谓词与嵌套子对象图建模边界**：[列表属性与半结构化建模](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **`RANGE` 前缀、`TEXT` 子串与 Lucene `FULLTEXT` 索引分工**：[字符串与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **`CREATE`、`SET +=`、`MERGE` 原子拆点建边与 `DETACH DELETE`**：[新增与批写](./writes#insert) · [局部更新](./writes#update) · [MERGE 幂等写入](./writes#upsert) · [安全删除](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **隐式 `GROUP BY`、`COUNT {}` 条件计数与 `UNWIND range` 空桶补零**：[隐式分组聚合与空桶补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`OPTIONAL MATCH` 防笛卡尔积、有界可变长路径与 `shortestPath`**：[多跳遍历与防膨胀](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`CALL (cat) { ... }` 横向子查询分组 Top-N**：[分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`EXPLAIN` / `PROFILE`、`DbHits` 与三大性能红线算子**：[执行计划与红线算子](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测计划见 [示例数据操作](../sample-data-ops)

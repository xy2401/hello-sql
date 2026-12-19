# Oracle SQL 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，结合 **Oracle Database 19c LTS、21c、23ai 与 26ai** 的核心演进，系统梳理 Oracle SQL 的高频实用写法、空串与 `MERGE` 红线以及真实游标计划剖析准则。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **官方 26ai 容器实测计划与耗时**：[Oracle 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（R）</h3><p>空串等价 NULL、DECODE 安全相等、IN 65,535 上限、OR 游标、OSON JSON 与 Oracle Text。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 新增、更新与删除（CUD）</h3><p>23ai 多行 VALUES、JSON_TRANSFORM、MERGE 两大铁律与 23ai RETURNING OLD/NEW、分批删除。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 聚合、分桶与窗口</h3><p>23.26+ FILTER、可卷起 HLL 三件套、WIDTH_BUCKET、CONNECT BY NOCYCLE、KEEP 与 26ai QUALIFY。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与调优</h3><p>GATHER_PLAN_STATISTICS + DISPLAY_CURSOR、E-Rows * Starts 对比 A-Rows 与 Bind Peeking 排查。</p></a></article>
</div>

---

## 按任务快速定位

- **空串等价 `NULL`、`IN` 列表上限与 `OR` 游标**：[空值语义、`DECODE` 与深分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **原生二进制 `JSON`、`JSON_TABLE` 与 `JSON_EXISTS`**：[OSON `JSON` 展开与检索](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **Oracle Text 中文分词与 `SYNC (ON COMMIT)`**：[`CTXSYS.CONTEXT` 与中文词法器](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **批量新增、`JSON_TRANSFORM` 与分批删除**：[新增、局部更新与安全删除](./writes#insert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **`MERGE` 两大铁律与 23ai `RETURNING OLD/NEW`**：[`ORA-38104` / `ORA-30926` 避坑与 Upsert](./writes#upsert) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **可卷起 HLL 去重、`WIDTH_BUCKET` 与时间轴补零**：[条件聚合、HLL 三件套与 `CONNECT BY` 补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`APPLY`/`LATERAL`、递归 CTE 与 `CONNECT BY NOCYCLE`**：[横向关联与防环层级遍历](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`KEEP (DENSE_RANK FIRST)`、26ai `QUALIFY` 与 `IGNORE NULLS`**：[分组 Top-N 与窗口前向填充](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **真实游标计划、绑定变量窥探与逻辑读排查**：[`GATHER_PLAN_STATISTICS` 与 `DISPLAY_CURSOR`](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain)

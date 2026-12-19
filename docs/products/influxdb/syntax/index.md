# InfluxDB (Flux & TSM) 常用查询与调优语法

本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题，整理 **InfluxDB（实测 2.7，TSM + TSI 存储引擎与 Flux 函数式管道；3.x 系列演进至基于 Apache Arrow / DataFusion 的 SQL 与 InfluxQL）** 的高频写法、高基数红线与算子剖析规范。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/)
- **容器实测结果与算子剖析**：[InfluxDB 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询（Flux · R）</h3><p>Tag vs Field 高基数红线、range() 时间剪枝、group() 跨 Series 排序分页、扁平模型边界与左前缀正则。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 写入、覆盖与删除（CUD）</h3><p>Line Protocol 批量写入、TSM 追加覆写语义、Series Key + Timestamp 天然幂等主键陷阱与 Retention Policy 清理。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 窗口聚合、Pivot 与分组 Top-N</h3><p>存储层聚合下推、aggregateWindow 空桶补零与 LOCF 前向填充、schema.fieldsAsCols() 替代 join 与分区 top()。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 执行计划与 Profiler 剖析</h3><p>import "profiler" 采集 query/operator 两张系统表、MaxAllocated 峰值内存与存储层下推判定。</p></a></article>
</div>

---

## 按任务快速定位

- **Tag/Field 高基数红线、`range()` 剪枝与 `group()` 跨表分页**：[高基数红线、时间剪枝与流式分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **扁平窄表模型边界与集合 `contains()` 过滤**：[扁平模型与集合过滤](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **TSI 左前缀正则剪枝与 Field 正则避坑**：[正则过滤红线](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **Line Protocol 写入、天然幂等主键覆盖陷阱与过期策略**：[批量写入](./writes#insert) · [覆写修正](./writes#update) · [天然幂等主键](./writes#upsert) · [删除与保留策略](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **下推友好聚合、`aggregateWindow` 空桶补零与 `fill(usePrevious: true)`**：[时间窗口聚合与补齐](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **`schema.fieldsAsCols()` / `pivot` 替代双流 `join()`**：[宽表旋转与关联边界](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **按维度 `group()` 分表后执行 `top()` 提取峰值**：[分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`import "profiler"` 算子级耗时与下推验证**：[Flux Profiler 剖析](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测剖析见 [示例数据操作](../sample-data-ops)

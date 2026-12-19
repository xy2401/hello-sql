# Browser Database（IndexedDB / OPFS / WASM）常用查询语法

浏览器原生存储（**IndexedDB 2.0/3.0** 与 **Origin Private File System (OPFS)**）以及构建于其上的 WebAssembly 数据库引擎（**SQLite-WASM**、**PGlite**、**DuckDB-WASM**、**SurrealDB-WASM**）构成了现代 Local-First 应用的客户端持久层。IndexedDB 没有查询优化器或服务端聚合算子，一切过滤、分页、分桶与关联都依赖**键序编码（Key Ordering）**、**游标步进（`IDBCursor`）**与**微任务事务生命周期控制**。本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题整理高频写法与避坑红线。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) · 在线交互运行：[🧪 IndexedDB 实验台](/playground/indexeddb)
- **无头 Chrome 158 真实采集结果**：[Browser Database 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询与游标分页（R）</h3><p>W3C 合法键类型与 null/boolean 红线、复合数组索引深分页、multiEntry 数组索引与左前缀检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 事务写入、幂等与 OPFS（CUD）</h3><p>put 覆盖 vs add 防重与 event.preventDefault()、TransactionInactiveError 避坑与 Worker OPFS 同步句柄。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 免反序列化分桶、关联与 Top-N</h3><p>index.count 与 openKeyCursor 15m 分桶补零、跨 ObjectStore 单事务横向关联、Top-N 与 DuckDB-WASM 分层。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 扫描计数、配额与跨源隔离</h3><p>keysExamined 游标剖析、Worker OPFS 耗时测量、StorageManager 驱逐防护、onversionchange 与 COOP/COEP。</p></a></article>
</div>

---

## 按任务快速定位

- **W3C 合法键类型、`null`/`boolean` 禁区与复合键 `IDBKeyRange` 游标深分页**：[合法键类型与复合键游标分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **`multiEntry` 标签数组索引与对象数组同元素匹配**：[数组索引与嵌套对象过滤](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **`'\uffff'` 左前缀检索与 SQLite-WASM FTS5 全文检索**：[左前缀与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **防自动提交写入、`put` vs `add` 幂等防重（`event.preventDefault()`）、OPFS 同步读写与范围删除**：[写入与 OPFS](./writes#insert) · [事务内局部更新](./writes#update) · [幂等写入与防回滚](./writes#upsert) · [删除与清理](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **`index.count`、`openKeyCursor` 免反序列化 15 分钟分桶补零与 DuckDB-WASM OLAP**：[键游标聚合与 15m 分桶补零](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **跨 ObjectStore 单事务关联与 `TransactionInactiveError` 陷阱**：[跨 Store 关联与事务陷阱](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **倒序复合索引分组 Top-N（Lateral Top-N）**：[同事务分组 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **游标扫描计数、Worker OPFS 计时、存储配额驱逐与 `crossOriginIsolated` 检查**：[浏览器存储剖析与红线](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测案例：[示例数据操作](../sample-data-ops) · 在线运行：[🧪 实验台](/playground/indexeddb)

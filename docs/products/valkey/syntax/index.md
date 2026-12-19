# Valkey 常用操作模式与性能剖析语法

Valkey 9.0 是由 Linux 基金会托管、完全开源（BSD-3-Clause）的高性能内存键值与多结构数据库（源自 Redis 7.2 分支，并在多核异步 I/O 字典加速、内存效率、**Hash 字段级独立 TTL（`HEXPIRE`）**与统一 **`COMMANDLOG`** 审计等方向持续演进）。本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题梳理 Valkey 高频模式。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) · Redis 对照：[Redis 常用操作语法](/products/redis/syntax/)
- **容器实测结果与底层编码剖析**：[Valkey 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询与游标扫描（R）</h3><p>空键与二进制安全语义、带 TYPE 过滤的 SCAN、ZRANGE 分数游标分页、Hash/HTTL 与字典序前缀查询。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 写入、字段级 TTL 与幂等（CUD）</h3><p>HEXPIRE/HTTL 字段独立过期、SET NX EX/XX GET、EVAL Lua 原子脚本、Streams 消费组与 UNLINK 异步删键。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 去重分桶、关联组装与榜单</h3><p>12 KB HyperLogLog 去重、listpack Hash 分桶、Pipeline/{tenant_42} 槽位对齐与 ZINTER/ZUNIONSTORE 榜单。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. COMMANDLOG 与内存剖析</h3><p>COMMANDLOG SLOW / LARGE-REQUEST / LARGE-REPLY 统一审计、OBJECT ENCODING 与 MEMORY USAGE 诊断。</p></a></article>
</div>

---

## 按任务快速定位

- **空键与二进制大小写语义、带 `TYPE` 过滤的 `SCAN` 与 `ZRANGE BYSCORE` 游标翻页**：[空值语义、SCAN 与 ZRANGE 深分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **Hash 精准字段投影、`HTTL` 字段剩余寿命与 JSON/结构化读取**：[Hash 投影、HTTL 与 JSON 读取](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **同分 ZSet 字典序前缀检索与 Valkey Search 全文/向量检索**：[字典序前缀与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **写入、`HEXPIRE` 字段级过期、`SET NX EX GET` 幂等、Lua 脚本、Streams 与 `UNLINK`**：[写入与 Streams](./writes#insert) · [局部更新与 HEXPIRE](./writes#update) · [幂等与 Lua 脚本](./writes#upsert) · [安全删除与 TTL](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **HyperLogLog 常数内存去重与 Hash 分桶计数**：[HLL 去重与 Hash 分桶](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **Pipeline 批处理与 Cluster `{hash_tag}` 槽位对齐**：[Pipeline 与槽位对齐](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`ZINTER`/`ZUNIONSTORE` 多维加权榜单与分组 Top-N**：[加权榜单与 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`COMMANDLOG`（慢命令/大请求/大响应）、`OBJECT ENCODING` 与 `MEMORY USAGE`**：[COMMANDLOG 与内存编码剖析](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测案例：[示例数据操作](../sample-data-ops)

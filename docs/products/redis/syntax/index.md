# Redis 常用操作模式与性能剖析语法

Redis 8.2 是基于单线程事件循环（配合多线程网络 I/O）的高性能内存多数据结构存储。由于没有通用 SQL 优化器替慢语句兜底，**每一条命令的时间复杂度 `O(1)` vs `O(N)` 直接决定了是否会阻塞整个实例**。本手册按 **查（Queries）、写（Writes）、析（Analytics）、调（Explain）** 四个主题梳理 Redis 高频模式与红线准则。

- **跨库横向对照**：[SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) · Valkey 分支对照：[Valkey 常用操作语法](/products/valkey/syntax/)
- **容器实测结果与底层编码剖析**：[Redis 示例数据操作](../sample-data-ops)

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 常用查询与游标扫描（R）</h3><p>空键与缓存穿透防护、SCAN 渐进游标、ZRANGE 统一深分页、JSONPath/Hash 投影与字典序前缀检索。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 写入、原子更新与幂等（CUD）</h3><p>SET NX EX 幂等令牌、XX GET 乐观替换、EVAL Lua 原子扣减、Streams 消费组与 UNLINK 异步删大键。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 去重分桶、关联组装与榜单</h3><p>12 KB HyperLogLog 亿级 UV、listpack Hash 分桶计数、Pipeline/{hash_tag} 组装与 ZINTER/ZUNION Top-N。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 耗时与内存编码剖析</h3><p>SLOWLOG GET、LATENCY DOCTOR、OBJECT ENCODING listpack 退化核验与 MEMORY USAGE 大键诊断。</p></a></article>
</div>

---

## 按任务快速定位

- **空键哨兵防穿透、`SCAN` 替代 `KEYS *` 与 `ZRANGE BYSCORE` 游标分页**：[空值语义、SCAN 与 ZRANGE 深分页](./queries#pagination) · 跨库对照：[筛选、空值与游标分页](/matrix/sql-dialects/pagination)
- **Hash 局部投影与 RedisJSON JSONPath 读取**：[Hash 与 JSONPath 读取](./queries#json) · 跨库对照：[JSON 与数组匹配](/matrix/sql-dialects/json-arrays)
- **同分 ZSet 字典序前缀补全与 RediSearch 全文检索**：[字典序前缀与全文检索](./queries#text) · 跨库对照：[模糊匹配与全文检索](/matrix/sql-dialects/text-search)
- **基础写入、原子增量、`SET NX EX` 幂等锁、Lua 脚本与 `UNLINK` 清理**：[写入](./writes#insert) · [局部更新与 Lua](./writes#update) · [幂等与 Streams](./writes#upsert) · [安全删除与 TTL](./writes#delete) · 跨库对照：[幂等写入与返回行](/matrix/sql-dialects/upsert)
- **HyperLogLog 常数内存去重与 `listpack` Hash 分桶计数**：[HLL 去重与 Hash 分桶](./analytics#aggregation) · 跨库对照：[聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)
- **Pipeline 批量组装与 Cluster `{hash_tag}` 槽位约束**：[Pipeline 与多键组装](./analytics#joins) · 跨库对照：[关联与递归 CTE](/matrix/sql-dialects/joins-cte)
- **`ZINTER`/`ZUNIONSTORE` 加权榜单与分组 Top-N**：[加权榜单与 Top-N](./analytics#window) · 跨库对照：[窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)
- **`SLOWLOG`、`LATENCY DOCTOR`、`OBJECT ENCODING` 与 `MEMORY USAGE`**：[性能与内存编码剖析](./explain#explain) · 跨库对照：[执行计划与调优红线](/matrix/sql-dialects/explain) · 实测案例：[示例数据操作](../sample-data-ops)

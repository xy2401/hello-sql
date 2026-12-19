# 全链路追踪 TRACING ON

Cassandra 没有传统关系型数据库的代价优化器与 `EXPLAIN` 计划树；性能瓶颈取决于**协调节点扇出副本数、读路径合并的 Memtable/SSTable 数量以及跳过的墓碑（Tombstone）数量**。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测追踪时间线见 [Cassandra 示例数据操作](../sample-data-ops)。

## 1. 黄金剖析命令：`TRACING ON` 与 `system_traces` {#explain}

- **为什么没有传统 `EXPLAIN`**：CQL 没有基于代价的多表连接计划器，查询路径在语法解析阶段就由主键与索引结构唯一确定。
- **开启微秒级分布式追踪**：在 `cqlsh` 中执行 **`TRACING ON;`** 后运行查询（或在驱动程序中对单次 Statement 调用 `enableTracing()`），直接检视输出的追踪会话表（底层持久化于 **`system_traces.sessions`** 与 **`system_traces.events`**）：
  1. **协调端总耗时与副本扇出**：确认是单分区精确路由（`Executing single-partition query on ...`）还是危险的全环 Range Scan；
  2. **存储引擎读取明细与墓碑告警**：紧盯 **`Read X live rows and Y tombstone cells`**——一旦 `tombstone cells` 飙升（或接近 `tombstone_failure_threshold = 100000`），必须立即治理 `NULL` 写入、范围删除或 TTL 过期堆积；
  3. **索引与缓存命中**：观察布隆过滤器（Bloom Filter）误判率、分区键缓存（Key Cache）命中与实际下沉扫描的 SSTable 数量。

```sql
-- 1. 在 cqlsh 中开启分布式追踪并执行目标查询
TRACING ON;

SELECT tenant_id, created_at, order_id, status, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-east-01'
  AND (created_at, order_id) < ('2026-10-01 01:30:00+0000', 'ORD-0018')
LIMIT 5;

TRACING OFF;

-- 2. 按 session_id 复查历史追踪事件明细
SELECT event_id, source, source_elapsed, activity
FROM system_traces.events
WHERE session_id = 00000000-0000-0000-0000-000000000000;
```

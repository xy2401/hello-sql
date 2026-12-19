# 分片级追踪 TRACING ON

由于 ScyllaDB 采用 Shard-per-Core 共享无锁架构，调优不仅要看节点路由，还要确认查询是否停留在**单个 CPU 核心（`[shard X]`）**内并命中内存 **Row Cache**。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测与分片追踪见 [ScyllaDB 示例数据操作](../sample-data-ops)。

## 1. 开启 Shard 级微秒追踪：`TRACING ON` {#explain}

在 `cqlsh` 中执行 **`TRACING ON;`** 后运行 CQL，检视 `system_traces` 输出的精细事件流（**重点观察每行末尾的 `[shard X]` 标识**）：

1. **核验 CPU Shard 路由**：单分区点查与局部二级索引查询应全程停留在同一个 **`[shard 0]`**（或目标单核）内微秒级完成，无跨核/跨节点消息转发；
2. **核验 Row Cache 命中**：观察事件流中是直接 **`Row cache hit`** 内存返回，还是下沉到了 **`Querying SSTable`** 磁盘合并读取（离线大扫应配合 `BYPASS CACHE` 避免污染该缓存）；
3. **监控 `ALLOW FILTERING` 丢弃率**：若追踪日志中连续出现大量内部页获取而最终产出极少，说明发生了严重的读放大，需补建局部二级索引或物化视图。

```sql
-- 开启 Shard 级微秒追踪
TRACING ON;

SELECT tenant_id, created_at, order_id, status, total_cents
FROM orders_by_tenant
WHERE tenant_id = 'ten-sh-01'
  AND (created_at, order_id) < ('2026-10-01 01:30:00+0000', 'ORD-0018')
LIMIT 5;

TRACING OFF;
```

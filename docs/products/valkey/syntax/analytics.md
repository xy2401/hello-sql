# 去重分桶、关联组装与榜单分析

Valkey 9.0 面向高吞吐实时统计场景，通过 HyperLogLog、紧凑 `listpack` Hash 分桶、Pipeline 槽位批处理与 ZSet 加权集合运算，在亚毫秒级延迟下完成去重、聚合与 Top-N 榜单。

## 1. HyperLogLog 常数内存去重与 Hash 分桶计数 {#aggregation}

- **时间分桶与 HyperLogLog 常数内存去重**：15 分钟活跃设备/用户去重使用 **`PFADD` + `PFCOUNT` + `PFMERGE`**（单桶封顶 **12 KB**，标准误差约 `0.81%`），彻底避免百万级 Set 撑爆内存（跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)）。
- **紧凑 `listpack` Hash 分桶计数**：多项数值指标通过 **`HINCRBY`** 聚合在同一个时间桶 Hash 中（小字段数时命中紧凑连续内存 `listpack` 编码），需要单指标或单维度独立过期时可结合 `HEXPIRE` 精准回收。

```text
# 1. 15 分钟活跃设备 HLL 去重与按日合并
PFADD uv:20261001:0015 dev-01 dev-02 dev-01
PFCOUNT uv:20261001:0015
PFMERGE uv:20261001:daily uv:20261001:0000 uv:20261001:0015

# 2. 同时间桶多指标原子累加
HINCRBY metrics:20261001:0015 total 1
HINCRBY metrics:20261001:0015 err_5xx 1
```

---

## 2. Pipeline 批量组装与 Cluster `{hash_tag}` 槽位对齐 {#joins}

- **Pipeline 压缩网络 RTT**：多键读取优先合并进单次 **Pipeline**，将 `N` 次网络往返压缩至 `1` 次（跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)）。
- **分片集群多键槽位对齐**：在 Cluster 模式下，凡涉及多键原子操作的命令（`MGET`、`ZINTER`、`PFMERGE`、`EVAL`），必须通过 **`{tenant_42}`** Hash Tag 确保相关键落入同一哈希槽（Slot 0–16383），否则直接报 `CROSSSLOT` 错误。

```text
# 通过 {tenant_42} 将多键路由至同一哈希槽，支持单次 MGET 或 EVAL 原子组装
MGET {tenant_42}:profile {tenant_42}:limits {tenant_42}:billing
```

---

## 3. `ZINTER`/`ZUNIONSTORE` 多维加权榜单与分组 Top-N {#window}

- **实时加权集合运算与分组 Top-N**：通过 **`ZINTER`** / **`ZUNIONSTORE`**（配合 `WEIGHTS` 与 `AGGREGATE SUM|MAX`）对多维度评分 ZSet 做加权交并集，实时计算分组或全局 Top-N，再用 `ZRANGE ... REV WITHSCORES LIMIT 0 N` 输出（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）。

```text
# 1. 合成多维加权榜单（同槽位 {rank}）
ZUNIONSTORE {rank}:combined 2 {rank}:sales {rank}:views WEIGHTS 0.8 0.2 AGGREGATE SUM

# 2. 输出 Top-5
ZRANGE {rank}:combined 0 4 REV WITHSCORES

# 3. 不落盘计算交集榜单
ZINTER 2 {rank}:sales {rank}:promo WEIGHTS 1 1 WITHSCORES
```

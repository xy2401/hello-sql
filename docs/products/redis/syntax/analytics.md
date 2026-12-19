# 去重分桶、关联组装与榜单分析

Redis 不提供通用 `GROUP BY` / `JOIN` / `OVER()` 算子，而是通过**选对数据结构**把高并发统计、去重与 Top-N 的计算摊销在写入路径上。本页汇总 Redis 在常数内存去重、Hash 分桶、Pipeline 多键组装与多维加权榜单中的核心范式。

## 1. HyperLogLog 常数内存去重与 Hash 分桶计数 {#aggregation}

- **12 KB 解决亿级 UV 去重**：用 `SADD` 集合存千万级用户 ID 会消耗数百 MB 内存；改用原生 **HyperLogLog**（`PFADD`、`PFCOUNT`、跨桶合并 `PFMERGE`），每个时间桶最多仅占 **12 KB** 内存（标准误差 `0.81%`）（跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)）。
- **多指标原子分桶计数**：将同一 15 分钟窗口的多项指标聚合在单个 Hash 键（如 `metrics:20261001:0015`）中，利用 `HINCRBY` 原子累加——字段数较少时底层采用紧凑连续内存 **`listpack`** 编码，比拆成几十个独立 String 键节省 60%+ 字典元数据开销。

```text
# 1. 15 分钟窗口 UV 近似去重与按日合并
PFADD uv:20261001:0015 usr-01 usr-02 usr-01
PFCOUNT uv:20261001:0015
PFMERGE uv:20261001:daily uv:20261001:0000 uv:20261001:0015

# 2. 同一时间桶的多指标紧凑 Hash 累加
HINCRBY metrics:20261001:0015 total 1
HINCRBY metrics:20261001:0015 err_5xx 1
HMGET metrics:20261001:0015 total err_5xx
```

---

## 2. Pipeline 批量多键组装与 Cluster `{hash_tag}` {#joins}

- **应用侧关联与 Pipeline 消除 RTT**：二级索引维护在 Set 或 ZSet（如 `idx:orders:VIP` 存放订单 ID），先取一页 ID，再通过 **Pipeline**（或同槽位 `MGET`）一次网络往返批量拉取 `order:<id>` Hash 详情（跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)）。
- **Redis Cluster 同槽位约束**：在分片集群中，跨键多键命令（`MGET`、`SUNION`、`ZINTER`、`PFMERGE`、`EVAL`）要求所有键具有相同的 **`{hash_tag}`** 以落入同一哈希槽（Slot 0–16383），否则直接报 **`CROSSSLOT Keys in request don't hash to the same slot`** 错误！

```text
# 1. 同槽位多键批量读取（括号内的 {tenant:42} 决定哈希槽）
MGET {tenant:42}:profile {tenant:42}:quota {tenant:42}:plan

# 2. 典型二级索引两步组装（第二步在客户端合并入同一 Pipeline 发送）
ZRANGE idx:orders:VIP 0 9 REV
# Pipeline 批量拉取：HMGET order:ORD-901 status total_cents / HMGET order:ORD-902 status total_cents ...
```

---

## 3. `ZINTER`/`ZUNIONSTORE` 多维加权榜单与分组 Top-N {#window}

- **分组与全局 Top-N**：每个分组独立维护一个 ZSet（如 `rank:cat:storage`），写入时顺手 `ZADD` 更新分值，读取分组 Top-N 只需 `O(log N + K)` 的 `ZRANGE ... REV WITHSCORES LIMIT 0 K`（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）。
- **实时加权集合运算**：利用 **`ZUNIONSTORE`** / **`ZINTER`** 支持 `WEIGHTS` 与 `AGGREGATE SUM|MAX`，可实时合成日榜 + 周榜综合热度或求多个维度的交集榜单（Cluster 下参与运算的键须带相同 `{hash_tag}`）。

```text
# 1. 合并日榜（权重 0.7）与周榜（权重 0.3）生成综合热度榜
ZUNIONSTORE {rank}:hot 2 {rank}:daily {rank}:weekly WEIGHTS 0.7 0.3 AGGREGATE SUM

# 2. 取综合榜前 5 名及得分
ZRANGE {rank}:hot 0 4 REV WITHSCORES

# 3. 实时计算两个标签集合的交集榜单（不落盘）
ZINTER 2 {rank}:daily {rank}:vip_items WEIGHTS 1 1 WITHSCORES
```

# 性能与内存编码剖析

Redis 没有传统关系型数据库的 `EXPLAIN` 计划树；线上稳定性排查聚焦**单线程阻塞耗时**、**主线程延迟毛刺**与**大键（BigKey）底层编码膨胀**三大维度。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测与编码对比见 [Redis 示例数据操作](../sample-data-ops)。

## 1. 黄金剖析命令：`SLOWLOG`、`LATENCY` 与 `OBJECT ENCODING` {#explain}

- **命令耗时诊断（`SLOWLOG GET 20`）**：查看服务端纯命令执行时间（**不含网络 RTT**，单位微秒 `µs`）超过 `slowlog-log-slower-than`（默认 `10000 µs = 10 ms`）的慢命令；若某条 `O(N)` 命令（如 `KEYS`、`HGETALL`、`SMEMBERS`、无界 `LRANGE 0 -1`）反复上榜，必须立即改写为游标或有界读取。
- **延迟尖峰诊断（`LATENCY LATEST` / `LATENCY DOCTOR`）**：定位 AOF fsync 阻塞、Fork RDB 页表拷贝或大键过期集中清理引发的主线程毛刺。
- **大键与底层编码核验（黄金三件套）**：
  1. **`OBJECT ENCODING <key>`**：核验小 Hash / 小 ZSet 是否命中紧凑连续内存 **`listpack`**（一旦单个元素过大或元素数超过 `hash-max-listpack-entries` / `zset-max-listpack-entries`，会**不可逆退化**为高内存开销的 `hashtable` / `skiplist`！）；
  2. **`MEMORY USAGE <key> SAMPLES 5`**：精确评估单个键连同指针与分配器碎片的真实字节占用；
  3. **无阻塞清理**：确认发现百万级元素大键后，**严禁直接 `DEL`**（阻塞主线程），必须使用后台异步回收命令 **`UNLINK <key>`**！

```text
# 1. 查看最近 20 条慢命令与延迟事件诊断建议
SLOWLOG GET 20
LATENCY LATEST
LATENCY DOCTOR

# 2. 核验键的底层编码与真实内存占用
OBJECT ENCODING metrics:20261001:0015
MEMORY USAGE metrics:20261001:0015 SAMPLES 5

# 3. 发现大键后使用异步回收释放
UNLINK big:legacy:hash
```

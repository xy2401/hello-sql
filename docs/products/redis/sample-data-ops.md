---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Redis 示例数据操作

查看 Docker 容器（Redis 8.2.9）实测采集的多数据结构 CLI 命令返回值、0 微秒阈值服务端 `SLOWLOG` 微秒耗时，以及目标键的 `OBJECT ENCODING` 与 `MEMORY USAGE` 内存编码剖析。对应键值建模与原子并发守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/redis.json" />

## 数据与运行范围

本组包含 8 组纯净 Redis CLI 指令，覆盖 `SCAN ... MATCH ... TYPE hash` 非阻塞渐进式游标遍历、统一 `ZRANGE ... BYSCORE REV LIMIT` 开区间分数游标分页、紧凑 `listpack` 编码 Hash 15 分钟时间桶 `HMGET` 与缺桶 `null` 对齐、`PFCOUNT` 多窗口 HyperLogLog 联合独立访客估计、`ZINTER ... WEIGHTS` 内存加权交集综合榜单、Redis 8.2 原生内置 `JSON.MGET` JSONPath 对象数组单元素多条件过滤、`SET ... NX EX ... GET` 单指令原子幂等占坑，以及 `EVAL` Lua 脚本单线程原子校验扣减配额并追加有界 Stream（`XADD MAXLEN ~`）。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 redis-samples](https://github.com/xy2401/hello-docker/tree/main/compose/redis-samples)。

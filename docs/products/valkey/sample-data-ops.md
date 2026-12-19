---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Valkey 示例数据操作

查看 Docker 容器（Valkey 9.0.5）实测采集的 CLI 命令返回值、0 微秒阈值 `COMMANDLOG SLOW` 服务端微秒耗时，以及目标键的 `OBJECT ENCODING` 与 `MEMORY USAGE` 内存编码剖析。对应字段级过期与多结构建模守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/valkey.json" />

## 数据与运行范围

本组包含 8 组纯净 Valkey CLI 指令，覆盖 `SCAN ... MATCH ... TYPE hash` 非阻塞游标迭代、`ZRANGE ... BYSCORE REV LIMIT` 开区间分数游标翻页、Valkey 9.0 原生 Hash 字段级独立过期 `HEXPIRE ... NX FIELDS` 与 `HTTL` 三态返回（`-1` 永久 / 正整数剩余秒数 / `-2` 字段缺失）、紧凑 `listpack` Hash 15 分钟指标分桶 `HMGET`、`PFCOUNT` 跨地域 HyperLogLog 并集 UV 统计、`ZINTER ... WEIGHTS` 实时加权排行榜、`SET ... NX EX ... GET` Webhook 原子幂等锁，以及 Stream 消费组 `XREADGROUP ... >` 与 `XPENDING` 待确认队列巡检。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 valkey-samples](https://github.com/xy2401/hello-docker/tree/main/compose/valkey-samples)。

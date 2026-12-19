---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Apache Cassandra 示例数据操作

查看 Docker 容器（Apache Cassandra 5.0.9）实测采集的 CQL 宽列查询结果与 `TRACING ON` 协调节点及存储层微秒级链路剖析。对应分区键设计、墓碑红线与 SAI 索引守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/cassandra.json" />

## 数据与运行范围

本组包含 8 条纯净 CQL 语句（零 `ALLOW FILTERING`），基于确定性 `shop_lab` Keyspace 构建，覆盖单分区复合聚簇键元组 `(created_at, order_id) < (...)` 游标分页、`((device_id, day_bucket))` 复合时间桶分区键防大分区膨胀、单分区沿聚簇前缀 `GROUP BY` 免 Shuffle 聚合、`STATIC` 静态列单次分区读取同时返回父级客户资料与最新子订单、`PER PARTITION LIMIT 2` 预排序分组 Top-2、Cassandra 5.0 原生 `USING 'sai'`（Storage-Attached Indexing）标量与 `SET<TEXT> CONTAINS` 联合检索、专用 `COUNTER` 计数表查询，以及 Paxos 轻量级事务 `INSERT ... IF NOT EXISTS` 幂等防重与 `[applied]` 校验。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 cassandra-samples](https://github.com/xy2401/hello-docker/tree/main/compose/cassandra-samples)。

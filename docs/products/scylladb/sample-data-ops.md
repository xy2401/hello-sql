---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# ScyllaDB 示例数据操作

查看 Docker 容器（ScyllaDB 2025.2 · Seastar Shard-per-Core C++ 引擎）实测采集的 CQL 查询结果与带 `[shard 0]` 核级执行标识的 `TRACING ON` 微秒级链路剖析。对应分片路由、行缓存与本地二级索引守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/scylladb.json" />

## 数据与运行范围

本组包含 8 条纯净 CQL 语句，基于单分片轻量开发模式容器内的确定性 `shop_lab` Keyspace 构建，覆盖 Shard-Aware 单分区复合聚簇键元组游标分页、时间分桶分区扫描叠加 ScyllaDB 专属 `BYPASS CACHE`（防止冷区间扫描驱逐在线热点行缓存）、单分片沿聚簇前缀 `GROUP BY` 聚合、`STATIC` 静态列父子同读、`PER PARTITION LIMIT 2` 多品类预排序分组 Top-2、ScyllaDB 专属本地二级索引 `((tenant_id), status)` 单核命中、`WRITETIME(amount)` 单元格微秒时间戳与非冻结 `SET` 标签检视，以及轻量级事务 `INSERT ... IF NOT EXISTS` 线性一致幂等防重。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 scylladb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/scylladb-samples)。

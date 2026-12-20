# ScyllaDB 总览

ScyllaDB 是使用 C++ 重构的高性能 NoSQL 数据库，采用 Seastar 框架的 Thread-per-core 异步无锁单核架构，完全兼容 Apache Cassandra CQL 与 DynamoDB API，彻底消除了 JVM GC 停顿。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合宽列数据与 CQL 工作负载；Cassandra 兼容性不能替代驱动、配置和负载下的实际验证。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 scylladb-2026.1、scylladb-2026.2、scylladb-5.0）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（ScyllaDB 2025.2.5）实测采集的 CQL（含 `BYPASS CACHE` 与本地二级索引）结果及 `[shard 0]` `TRACING` 链路剖析，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

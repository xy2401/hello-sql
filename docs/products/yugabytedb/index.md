# YugabyteDB 总览

面向需要多节点复制和事务语义的应用。通过 PostgreSQL 协议访问 YSQL 时，数据仍由分布式存储层管理。

某个商家的订单按时间范围扫描，但写入集中在最近几分钟。对比哈希键和范围键，观察同一个索引能否同时满足均匀写入与连续读取。另见 [分布式 SQL 对照](/matrix/architecture)。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [YugabyteDB 2025.1](./version/yugabytedb-2025.1) 作为版本案例。另见 [官方资料](https://docs.yugabyte.com/stable/quick-start/linux/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

在 YugabyteDB 2025.1.4.0 的单节点 YSQL 实例中，按客户和时间查询，返回订单 102 与 103。客户 7 和 8 的合计金额分别为 4500 和 600 分。执行计划还记录了存储读取请求数。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="yugabytedb" />

<DatabaseProfile id="yugabytedb" />

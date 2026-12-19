# YugabyteDB 总览

面向需要多节点复制和事务语义的应用。通过 PostgreSQL 协议访问 YSQL 时，数据仍由分布式存储层管理。

某个商家的订单按时间范围扫描，但写入集中在最近几分钟。对比哈希键和范围键，观察同一个索引能否同时满足均匀写入与连续读取。另见 [分布式 SQL 对照](/matrix/architecture)。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [YugabyteDB 2025.1](./version/yugabytedb-2025.1) 作为版本案例。另见 [官方资料](https://docs.yugabyte.com/stable/quick-start/linux/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="yugabytedb" />

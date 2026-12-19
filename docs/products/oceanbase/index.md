# OceanBase 总览

一个集群可以承载多个租户。本文以社区版 MySQL 模式为例，学习订单事务、数据分区和业务资源隔离。

两家门店同时申请最后一件库存时，谁能扣减成功？先确认租户、会话与事务边界，再检查条件更新影响的行数。可结合 [事务与行锁演示](/reference/internals/transactions) 区分等待和回滚。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [OceanBase 4.3.5](./version/oceanbase-4.3.5) 作为版本案例。另见 [官方资料](https://docs.oceanbase.com/oceanbase-database/V4.3.5-quick-start-oceanbase-community-edition) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="oceanbase" />

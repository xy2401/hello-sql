# OceanBase 总览

一个集群可以承载多个租户。本文以社区版 MySQL 模式为例，学习订单事务、数据分区和业务资源隔离。

两家门店同时申请最后一件库存时，谁能扣减成功？先确认租户、会话与事务边界，再检查条件更新影响的行数。可结合 [事务与行锁演示](/reference/internals/transactions) 区分等待和回滚。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [OceanBase 4.3.5](./version/oceanbase-4.3.5) 作为版本案例。另见 [官方资料](https://docs.oceanbase.com/oceanbase-database/V4.3.5-quick-start-oceanbase-community-edition) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

在 OceanBase CE 4.3.5.6 的 MySQL 模式租户中，先把 1 号仓的库存从 8 减到 2，再回滚事务。回滚后商品 101 跨仓合计回到 20，商品 102 仍为 2。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="oceanbase" />

<DatabaseProfile id="oceanbase" />

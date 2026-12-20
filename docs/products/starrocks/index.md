# StarRocks 总览

面向实时分析的列式数据库，适合维度频繁变化、需要把最新状态与历史事实表关联查询的业务。

一天内同一商品多次变更库存，报表需要最后状态还是所有变更？对照 [Doris 的明细分析](../doris/)，从一行数据的含义选择表模型。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [StarRocks 3.5](./version/starrocks-3.5) 作为版本案例。另见 [官方资料](https://docs.starrocks.io/docs/introduction/Architecture/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

用 StarRocks 3.5.21 两次写入相同主键。1 号仓的商品 101 从 9 件变为 5 件，两个仓库的库存合计分别为 11 和 8。实验使用单副本主键表。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="starrocks" />

<DatabaseProfile id="starrocks" />

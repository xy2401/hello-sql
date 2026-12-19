# StarRocks 总览

面向实时分析的列式数据库，适合维度频繁变化、需要把最新状态与历史事实表关联查询的业务。

一天内同一商品多次变更库存，报表需要最后状态还是所有变更？对照 [Doris 的明细分析](../doris/)，从一行数据的含义选择表模型。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [StarRocks 3.5](./version/starrocks-3.5) 作为版本案例。另见 [官方资料](https://docs.starrocks.io/docs/introduction/Architecture/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="starrocks" />

# Apache Doris 总览

适合明细事件持续写入、分析人员需要在同一份数据上反复筛选和汇总的场景。

对同一订单连续上报两次，明细表会留下几行？把原始事件笔数和去重订单数一起列出，再比较 [StarRocks 主键表](../starrocks/) 的更新路径。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [Apache Doris 3.0](./version/doris-3.0) 作为版本案例。另见 [官方资料](https://doris.apache.org/docs/3.x/gettingStarted/quick-start/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="doris" />

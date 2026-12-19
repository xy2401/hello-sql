# HSQLDB 总览

HyperSQL 是 Java 关系数据库，支持内存目录与持久文件目录。它适合在应用进程内练习 SQL 标准语法，或通过独立服务器共享目录。

同一张业务表可以放在内存中，也可以用文件持久化。先把数据库 URL 和表的存储类型分开，再比较 [H2](../h2/) 的命名内存库生命周期。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [HSQLDB 2.7.4](./version/hsqldb-2.7.4) 作为版本案例。另见 [官方资料](https://hsqldb.org/doc/2.0/guide/guide.html) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="hsqldb" />

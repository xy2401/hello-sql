# HSQLDB 总览

HyperSQL 是 Java 关系数据库，支持内存目录与持久文件目录。它适合在应用进程内练习 SQL 标准语法，或通过独立服务器共享目录。

同一张业务表可以放在内存中，也可以用文件持久化。先把数据库 URL 和表的存储类型分开，再比较 [H2](../h2/) 的命名内存库生命周期。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [HSQLDB 2.7.4](./version/hsqldb-2.7.4) 作为版本案例。另见 [官方资料](https://hsqldb.org/doc/2.0/guide/guide.html) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

用 SqlTool 在 HSQLDB 2.7.0 内存库中生成派送清单。E 线为 `P11,P13`，W 线为 `P14`，第一站取到 P11。实测使用有序 `GROUP_CONCAT`，手册的 `LISTAGG` 示例针对 2.7.4。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="hsqldb" />

<DatabaseProfile id="hsqldb" />

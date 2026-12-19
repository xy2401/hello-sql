# H2 总览

Java 应用可把 H2 嵌入进程，按测试创建一套命名内存库，也可以用文件保存桌面应用数据。

集成测试中，为什么第二个连接看不到第一个连接刚建的表？先区分匿名库、命名内存库和文件库，再核对连接关闭的时机。可与 [HSQLDB](../hsqldb/) 对照。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [H2 2.3.232](./version/h2-2.3.232) 作为版本案例。另见 [官方资料](https://www.h2database.com/html/quickstart.html) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="h2" />

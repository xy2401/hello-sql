# H2 总览

Java 应用可把 H2 嵌入进程，按测试创建一套命名内存库，也可以用文件保存桌面应用数据。

集成测试中，为什么第二个连接看不到第一个连接刚建的表？先区分匿名库、命名内存库和文件库，再核对连接关闭的时机。可与 [HSQLDB](../hsqldb/) 对照。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [H2 2.3.232](./version/h2-2.3.232) 作为版本案例。另见 [官方资料](https://www.h2database.com/html/quickstart.html) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

H2 2.3.232 在同一个 JVM 的内存库中两次合并同一张小票。1 号店仍只有两张小票，共 3800 分。展开输出可查看 `RunScript` 的结果和 `EXPLAIN ANALYZE` 的扫描计数。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="h2" />

<DatabaseProfile id="h2" />

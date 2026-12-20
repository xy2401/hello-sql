# Firebird 总览

Firebird 既能作为独立服务管理业务数据库，也可以随应用嵌入。适合需要本地部署、事务处理和数据库内过程逻辑的业务系统。

试着用同一个业务键更新两次，再观察索引怎样缩小未处理记录的扫描范围。对照 [SQLite 写入语义](../sqlite/syntax/writes)，辨别覆盖更新和替换整行的差异。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [Firebird 5.0](./version/firebird-5.0) 作为版本案例。另见 [官方资料](https://firebirdsql.org/en/firebird-5-0/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

用 Firebird 5.0.4 的 `isql` 打开容器内的临时数据库文件。两个仓库各有一张未结单，剩余数量分别为 3 和 4。输出保留了明细查询计划。此次使用嵌入式连接。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="firebird" />

<DatabaseProfile id="firebird" />

# SurrealDB 总览

把课程放在一条记录里，以记录标识引用讲师。报名表能沿链接读取课程标题，也能把带属性的关系建模为边。

从报名记录读取学生姓名和课程标题，观察记录标识与字符串的差别。与 [关系表的 LEFT JOIN](/reference/learn/join-left) 对照时，先核对各自的数据集和缺失记录规则。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [SurrealDB 3.0.0](./version/surrealdb-3.0.0) 作为版本案例。另见 [官方资料](https://surrealdb.com/docs) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

[在浏览器运行报名查询](/playground/surrealdb?example=record-links) 使用本地 WASM 与预置记录。此处只验证浏览器环境中的查询，不代表服务端部署和迁移验证。

<DatabaseProfile id="surrealdb" />

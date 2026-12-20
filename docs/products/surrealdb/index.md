# SurrealDB 总览

把课程放在一条记录里，以记录标识引用讲师。报名表能沿链接读取课程标题，也能把带属性的关系建模为边。

从报名记录读取学生姓名和课程标题，观察记录标识与字符串的差别。与 [关系表的 LEFT JOIN](/reference/learn/join-left) 对照时，先核对各自的数据集和缺失记录规则。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [SurrealDB 3.0.0](./version/surrealdb-3.0.0) 作为版本案例。另见 [官方资料](https://surrealdb.com/docs) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

在 SurrealDB 3.0.0 原生 CLI 中打开临时内存库，读取两名学员并更新课程标题。引用字段变为「基础入门」，复制保存的标题仍是「入门」。也可以[在浏览器运行报名查询](/playground/surrealdb?example=record-links)，对照 WASM 预置数据。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="surrealdb" />

<DatabaseProfile id="surrealdb" />

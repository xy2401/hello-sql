# Qdrant 总览

面向检索服务，在一个请求中组合向量相似度、类别、范围或地理位置等条件。

从相同的三条记录出发，给每个 point 加上内容类型。对照 [Milvus](../milvus/) 的标量字段，用 [向量计算器](/matrix/vector) 观察先取前两名再过滤会漏掉谁。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [Qdrant 1.15.0](./version/qdrant-1.15.0) 作为版本案例。另见 [官方资料](https://qdrant.tech/documentation/quickstart/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

通过 Python 标准库调用 Qdrant 1.15.0 的 REST API。未过滤时前两名为 1、2，过滤图书后为 1、3。更新第 2 条记录的类别后，图书总数为 3。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="qdrant" />

<DatabaseProfile id="qdrant" />

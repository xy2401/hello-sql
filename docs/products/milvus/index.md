# Milvus 总览

把商品、文档或图片的向量表示与标量字段放在同一个集合中，按检索条件寻找相似对象。

把三条记录映射到二维空间，用 FLAT 做精确基准，再看标量过滤如何改变候选集合。可用 [向量计算器](/matrix/vector) 核对余弦分数，并与 [Qdrant](../qdrant/) 对照。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [向量存储与检索](./vectors) · [版本演进](./version/)

本手册选取 [Milvus 3.0.7](./version/milvus-3.0.7) 作为版本案例。另见 [官方资料](https://milvus.io/docs/quickstart.md) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

通过 Python 标准库调用 Milvus 3.0.7 的 REST API。在三条向量中，未过滤时前两名为 1、2，限定图书后为 1、3。更新第 2 条记录后又读取了它的类别。手册另附 PyMilvus 写法。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="milvus" />

<DatabaseProfile id="milvus" />

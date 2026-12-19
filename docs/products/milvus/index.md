# Milvus 总览

把商品、文档或图片的向量表示与标量字段放在同一个集合中，按检索条件寻找相似对象。

把三条记录映射到二维空间，用 FLAT 做精确基准，再看标量过滤如何改变候选集合。可用 [向量计算器](/matrix/vector) 核对余弦分数，并与 [Qdrant](../qdrant/) 对照。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [Milvus 3.0.7](./version/milvus-3.0.7) 作为版本案例。另见 [官方资料](https://milvus.io/docs/quickstart.md) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="milvus" />

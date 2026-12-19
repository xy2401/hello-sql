---
aside: false
---

# 数据库原理

同一张订单表，写查询、建索引和修改库存时会遇到三种不同的问题。先说出你预期的结果，再动手改变一个参数。

| 问题 | 交互演示 | 在本地数据库中验证 |
| --- | --- | --- |
| 为什么 3 名客户能查出 4 行？ | [连接如何配对](./joins) | [查询每位客户的订单数](/reference/exercises/?id=customer-orders) |
| 翻页为什么不必每次从头找？ | [B+ 树与范围检索](./indexes) | [对照两份执行计划](/playground/sqlite?example=indexes) |
| 别人刚提交的修改，我能看到吗？ | [事务、版本与锁](./transactions) | [在临时表上回滚](/playground/sqlite?example=transaction-rollback) |

## 一次查询经过什么

以“查出评分最高的两个章节”为例，先在 [SQLite WASM 工作台](/playground/sqlite?example=select-basic) 把上限改为 2，再问下面四个问题。

1. **解析与绑定**　语句是否合法，`score` 对应哪张表的哪一列？拼错字段时，执行器还没有开始读取数据。
2. **生成候选计划**　先过滤再排序，还是沿已有索引取前两条？是否要回到表中读取标题？先看 [索引与计划](./indexes)。
3. **估算代价并执行**　数据量和分布会影响选择。一次全表扫描在小表上可能很合理。连接两张大表时，还需要考虑匹配方式与中间结果的大小。
4. **返回结果**　排序键有重复时，补充唯一键作为并列时的次序，否则两次分页可能取到不同的行。

## 从单机到多节点

| 关注点 | 关键问题 | 动手验证方向 |
| --- | --- | --- |
| 行存与列存 | 点查整行还是聚合少量列？ | 用 [DuckDB 汇总 CSV](/playground/duckdb?example=csv-analysis)，检查参与读取和分组的列 |
| 日志与恢复 | 提交记录如何在崩溃后恢复？ | 查看 [SQLite 核心知识](/products/sqlite/core-concepts)，区分日志、检查点与备份 |
| 写入与压缩 | 持续写入如何影响后续读取？ | 在 [Cassandra 核心知识](/products/cassandra/core-concepts) 查找分区与存储组织 |
| 复制与分片 | 一个节点失效或某个键过热会发生什么？ | 从 [扩展与复制矩阵](/matrix/scaling) 选择需要在目标集群上复测的场景 |
| 分布式事务 | 一次请求失败重试会不会重复记账？ | 结合 [事务矩阵](/matrix/transactions) 和 [UPSERT 对照](/matrix/sql-dialects/upsert) 设计幂等键 |

浏览器内的图解是教学模型。各产品页面中的采集记录会单独标明环境，不能据此推断本机运行了分布式服务。

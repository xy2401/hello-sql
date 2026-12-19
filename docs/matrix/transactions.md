# 事务与一致性矩阵

| 产品 | 事务范围 | 默认/典型隔离 | 并发基础 | 分布式一致性 |
| :--- | :--- | :--- | :--- | :--- |
| PostgreSQL | 多表事务 | Read Committed | MVCC、行级锁 | 复制通常异步，可配置同步 |
| MySQL/InnoDB | 多表事务 | Repeatable Read | MVCC、行级锁、间隙锁 | 复制模式可选 |
| SQLite | 单文件事务 | Serializable 语义 | 单写者 | 不内建复制 |
| DuckDB | 支持 ACID 事务 | 快照隔离 | 进程内 MVCC、乐观并发控制 | 本地引擎不内建跨节点复制 |
| CockroachDB | 跨 Range 事务 | Serializable | MVCC + Raft | 强一致 |
| TiDB | 分布式事务 | Snapshot Isolation / RC | MVCC + Percolator | Raft 强一致存储 |
| MongoDB | 单文档原子，多文档事务 | Snapshot 能力 | WiredTiger MVCC | Replica Set 多数派语义 |
| Cassandra | 单分区原子批次 | 可调一致性 | LSM + quorum | 最终/可调一致性 |
| Redis/Valkey | 命令原子、MULTI/EXEC | 非关系隔离模型 | 单线程命令执行为主 | 复制与故障切换窗口 |

## 行锁和权限解决什么问题

两位编辑同时修改同一笔订单，涉及 [PostgreSQL 行级锁](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS) 或 [InnoDB 记录锁](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html)。限制编辑只能查看自己所属门店的订单，涉及 [PostgreSQL 行级安全策略](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)。能看到一行数据，并不意味着已经锁定了它。

[DuckDB 的事务保证](https://duckdb.org/why_duckdb) 适用于进程内分析场景。[MongoDB 多文档事务](https://www.mongodb.com/docs/manual/core/transactions/) 需要副本集或分片集群。选择产品时，先区分单条写入、多表更新和跨节点提交。

## 验收事务设计

- 明确断电、超时、客户端重试和主节点切换时的结果。
- 为幂等写入设计业务键。
- 不把“请求成功返回”直接等同于“跨区域永久提交”。
- 使用并发测试复现丢失更新、写偏差和死锁。

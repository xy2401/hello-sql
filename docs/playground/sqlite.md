---
pageClass: playground-page
aside: false
---

# SQLite WASM 工作台

从「查询 1」选择课程示例。运行整段代码后，可以切换各次查询的结果。点击「数据库概览」查看外键关系，或从侧栏选择表，预览前 100 行。

<DatabaseWorkbench engine="sqlite" title="SQLite WASM 工作台" />

## 核对前后两次查询

1. 选择「事务与并发」并整段运行。查看结果集 1 中加分后的 `changed`，再对照结果集 2 中回滚后的 `restored`。参见[第 17 课](/reference/learn/transaction-rollback)。
2. 选择「索引与执行计划」。两次执行计划分别对应单列索引和组合索引。切换结果集，观察额外排序步骤是否消失。参见[第 18 课](/reference/learn/indexes)。

每个有返回列的语句产生一个结果集。空查询仍显示列名，末尾的清理语句不会覆盖查询结果。每个结果集旁的耗时和影响行数都针对**整批语句**，无需再次相加。

影响行数按本次执行前后的 SQLite 累计写入数差值计算。仅执行 SELECT 时为 0。多条写入会累加，包含触发器、级联和后来回滚的写入，因此不能用它判断提交是否成功。多条语句默认不会自动组成一个事务。

临时模式使用内存数据库。本地模式在 Worker 内启用 `opfs-sahpool`，无需站点设置 COOP/COEP 响应头。

## 适合验证

- DDL、约束、事务和索引。
- `EXPLAIN QUERY PLAN` 与组合索引。
- SQLite 数据库文件导入导出。
- OPFS 持久化与单连接边界。

官方资料：[SQLite WASM](https://sqlite.org/wasm/doc/trunk/index.md)、[OPFS 持久化](https://sqlite.org/wasm/doc/tip/persistence.md)。

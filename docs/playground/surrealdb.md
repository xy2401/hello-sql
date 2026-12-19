---
pageClass: playground-page
aside: false
---

# SurrealDB WASM 工作台

在查询标签中选择「按课程列出章节」或「从报名记录读取姓名与课程」。先阅读 [SurrealDB 记录与关联](/reference/surrealdb)，再修改条件。本页使用 JavaScript SDK 与 WASM 引擎，临时模式连接 `mem://`，持久模式连接 `indxdb://`。

<DatabaseWorkbench engine="surrealdb" title="SurrealQL 多模型工作台" />

## 学习重点

- Record ID、文档字段和无固定表结构数据。
- SurrealQL 查询与关系遍历。
- 同一 API 在内存、IndexedDB 和远程服务之间的边界。

官方资料：[WASM Engine](https://surrealdb.com/docs/reference/javascript/engines/wasm)、[JavaScript SDK](https://surrealdb.com/docs/reference/javascript)。

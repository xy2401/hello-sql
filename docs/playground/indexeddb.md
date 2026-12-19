---
pageClass: playground-page
aside: false
---

# IndexedDB 工作台

编辑器运行 JavaScript，提供 `helpers.getAll`、`getByIndex`、`put`、`remove` 和 `count`。在查询标签中选择「按作者索引找书」，使用 `books` 的索引读取记录。

<DatabaseWorkbench engine="indexeddb" title="IndexedDB JavaScript 工作台" />

默认数据库包含 `books` 对象仓库，以及 `by_author`、`by_rating` 两个索引。返回数组会显示为结果表，`console.log` 会进入消息区域。

「按作者索引找书」应返回 Ada 的两本书，评分依次为 4.8 和 4.7。试着把作者改为 Lin，或用 `helpers.getAll('books')` 后再筛选。比较两种写法传到 JavaScript 的记录数。此处的 `getByIndex` 辅助函数专用于 `books`，其他仓库可通过 `db.transaction` 访问，详见 [IndexedDB 手册](/products/indexeddb/)。

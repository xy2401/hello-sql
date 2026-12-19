# SQLite WASM

用一次加分实验区分三个问题。执行了多少次写入？事务里读到什么？回滚后哪些改动还在？

## 看一次回滚前后的分数

打开 [SQLite 事务回滚实验](/playground/sqlite?example=transaction-rollback)，清除选区后点击「运行」。这段 SQL 从 `lessons` 复制三条记录到临时表，在事务中给每个分数加 1，查询一次，执行 `ROLLBACK` 后再查一次。

在初始数据中，切换两个结果集可以看到以下差别。

| 章节 ID | 加分后 `changed` | 回滚后 `restored` |
| --- | ---: | ---: |
| 1 | 89 | 88 |
| 2 | 95 | 94 |
| 8 | 90 | 89 |

工作台的「影响行数」仍可显示 3，因为它统计整批语句发生的写入。要判断修改是否保留，请看回滚后的查询结果。

试着把 `ROLLBACK` 改为 `COMMIT`，再完整运行一次。两次分数应当相同。示例末尾会删除临时表，原始 `lessons` 表的分数保持不变。

## 让数据库文件跨会话保留

临时模式使用 `:memory:`。若要导入自己的 SQLite 数据库文件，在「数据库概览」启用「本地持久工作区」，给实验取一个新名称，确认状态显示 OPFS 再导入。导入会替换该工作区的数据库文件，请保留原始副本。

本站在 Worker 中使用 `opfs-sahpool`。同一浏览器里打开多个标签页争用同一个句柄池时，另一个实例可能无法启用本地持久化。排查步骤见 [OPFS 与存储配额](./opfs)。

继续阅读 [SQLite 产品手册](/products/sqlite/)、[官方事务说明](https://www.sqlite.org/lang_transaction.html) 和 [SQLite WASM 持久化选项](https://sqlite.org/wasm/doc/trunk/persistence.md)。

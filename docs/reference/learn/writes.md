<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 14 · 数据写入

学习平台允许每章保存一条书签。再次收藏同一章节时覆盖备注，稍后可以改写或移除它。先在工作台的临时表中演练完整流程。

## 跟踪每次写入

`demo_bookmarks` 表以 `lesson_id` 为主键，因此同一个章节只能保留一条记录。这里的 `temp.` 明确指向当前连接的临时数据库。请在默认临时工作区执行完整示例。

<SqlLesson id="writes" />

| 操作 | 章节 1 的备注 | 章节 2 的备注 |
| --- | --- | --- |
| 批量 `INSERT` | 复习 | 已读 |
| 再次插入并处理冲突 | 今晚复习 | 已读 |
| 定向 `UPDATE` | 今晚复习！ | 已读 |
| 定向 `DELETE` | 今晚复习！ | 已移除 |

最终查询只有一行，`lesson_id = 1`、`note = '今晚复习！'`。最后的 `DROP` 清理演示表。`excluded.note` 表示这次尝试插入的新值。若只练习更新和删除，先把同一个 `WHERE` 放到 `SELECT` 中确认目标，防止漏写条件影响整张表。

## 动手验证重复请求

在清理之前把冲突更新语句复制一次，放在原语句之后。再试一次，这次只复制追加感叹号的 `UPDATE`。两次演练的最终备注有什么区别？

::: details 参考答案
连续两次把备注覆盖为同一个固定值，最终仍是「今晚复习！」。重复执行 `note = note || '！'` 则会得到「今晚复习！！」。因此，写法中出现 `ON CONFLICT` 并不能单独保证幂等，还要看每次更新如何计算新值。

想观察每一步，可把 `UPDATE` 的结尾改为 `WHERE lesson_id = 1 RETURNING lesson_id, note;`，工作台会额外显示更新后的行。
:::

继续阅读 [SQLite 写入示例](/products/sqlite/syntax/writes) 和[不同引擎的冲突处理](/matrix/sql-dialects/upsert)。

# SurrealQL 记录、链接与更新

## 沿报名记录找学员 {#example}

[打开本地 WASM 示例](/playground/surrealdb?example=record-links)。预置的 `enrollment` 记录有两个链接字段，分别指向学员与课程。使用课程记录标识筛选后，从两个不同的目标读取字段。

```sql
SELECT student.name AS learner, course.title AS title, status
FROM enrollment
WHERE course = course:sql
ORDER BY status;
```

浏览器预置库和原生 CLI 的[手册实测](/products/surrealdb/#capture)都返回两名学员。小陈的状态为 `active`，Grace 的状态为 `completed`，课程名相同。再加 `AND status = 'active'` 就只保留小陈。运行 [章节查询](/playground/surrealdb?example=lesson-list) 可查看同一门课的五个章节。

## 保存关联与历史快照

在新的临时会话里使用独立记录。记录链接会反映被引用记录的当前值，而 `original_title` 是复制保存的文本。以下写入例可按字段变化自行核对。

```sql
UPSERT demo_course:one SET title = '入门';
UPSERT demo_signup:one SET course = demo_course:one, original_title = '入门';
UPDATE demo_course:one SET title = '基础入门';
SELECT course.title AS current_title, original_title FROM demo_signup:one;
```

预期 `current_title` 为「基础入门」，`original_title` 为「入门」。如果要处理多个写入的失败边界，应明确事务如何开始和结束。对同一记录使用固定 ID，并不保证累加等操作可重复执行。参见 [官方 UPSERT 语义](https://surrealdb.com/docs/reference/query-language/statements/upsert)。

## 从结果回到执行成本

过滤发生在课程和报名两个不同对象上时，要检查候选数量与每条记录沿链接读取的字段数。调优前先比较只返回本表字段和返回链接字段两种查询。小样本不能验证服务端的长期吞吐、连接池或多用户策略。

延伸阅读 [记录关联例题](/reference/surrealdb) 与 [SQL 的连接和聚合](/reference/learn/join-left)。

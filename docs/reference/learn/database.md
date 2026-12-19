<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 01 · 数据库入门

教务员想查看课程目录，既要知道每门课由谁负责，也要看到还没发布的课程。先弄清楚「一门课」在数据库中对应什么。

## 把现实中的对象放进表

数据库管理一组相关的数据。关系表用**行**记录一件事，用**列**描述它的属性。这里 `courses` 的一行代表一门课，`lessons` 的一行代表一个章节。同一门课包含多个章节，`course_lessons` 记录它们的顺序。

| 字段 | 含义 | 可以重复吗 |
| --- | --- | --- |
| `id` | 课程主键，唯一标识课程 | 不可以 |
| `title` | 展示名称 | 可以 |
| `instructor_id` | 外键，指向 `users.id` | 可以，一位老师能开多门课 |
| `published` | 发布标志，取 0 或 1 | 可以 |

## 读出课程目录

`SELECT` 后面列出需要的字段，`FROM` 后面写表名，`ORDER BY id` 要求按编号升序展示。

<SqlLesson id="database" />

预期得到 4 行。第 1 门「SQL 从入门到进阶」与第 3 门「事务与并发控制」的老师编号都是 1。第 4 门「数据建模工作坊」的 `published` 是 0，表示还没发布。

## 动手核对老师身份

把查询改成 `SELECT id, name, role FROM users ORDER BY id;`。找出课程表中两位老师的姓名。注意 `courses.id` 和 `users.id` 即使碰巧相同，也不能用它们判断授课关系。

::: details 参考答案
`instructor_id = 1` 指向林晓，`instructor_id = 2` 指向 Ada。两人的 `role` 都是 `instructor`。在[多表连接](./join-left)一课会学习如何让数据库完成匹配。
:::

[查看整套样例库的六张表](./#样例库速查)。

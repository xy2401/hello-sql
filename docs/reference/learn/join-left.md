<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 09 · 多表连接

课程负责人需要同时看到总报名人数和仍在学习的人数。尚未发布的课程也要显示，两项人数都应该是 0。

## 从左表的一门课出发

`courses` 的主键是 `id`，`enrollments.course_id` 指向它。一名学员在一门课只有一条报名记录，`(user_id, course_id)` 是报名表的联合主键。

`INNER JOIN` 只输出匹配组合。`LEFT JOIN` 保留每一条左表记录，有多个匹配就展开为多行，完全没有匹配则补一行右侧为空的记录。用 `GROUP BY` 再汇总回每门课一行。

<SqlLesson id="join-left" />

想看每一行从哪里来，可以在 [连接图解](/reference/internals/joins) 中切换 INNER、LEFT 和 FULL，点选一行追溯配对的原始记录。

| 课程 | 报名人数 | 活跃人数 |
| --- | ---: | ---: |
| SQL 从入门到进阶 | 3 | 1 |
| 数据库性能实战 | 1 | 1 |
| 事务与并发控制 | 2 | 2 |
| 数据建模工作坊 | 0 | 0 |

第一门课的三条报名状态是 `active`、`completed`、`paused`，只有第一条计入活跃人数。第四门课没有报名，`COUNT(e.user_id)` 得到 0。试着换成 `COUNT(*)`，它会把外连接补出的那一行也算进去。

## 动手比较 ON 和 WHERE

只想显示活跃人数，同时保留零活跃的课程。先尝试在 `GROUP BY` 前加 `WHERE e.status = 'active'`，观察消失的是哪门课。再考虑把筛选移到连接条件。

::: details 参考答案
```sql
SELECT c.title, COUNT(e.user_id) AS active_students
FROM courses AS c
LEFT JOIN enrollments AS e
  ON e.course_id = c.id AND e.status = 'active'
GROUP BY c.id, c.title
ORDER BY c.id;
```

结果仍有 4 行，活跃人数依次为 1、1、2、0。`ON` 决定哪些报名可以匹配，`WHERE` 会在连接后剔除空行。如果还需要总报名人数，保留课上的条件计数。
:::

[换成客户与订单再练一次](/reference/exercises/?id=customer-orders) · [比较其他连接方式](/matrix/sql-dialects/joins-cte)。

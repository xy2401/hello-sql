<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 10 · 子查询

课程团队希望找出所有还没有学习记录的章节。即使某位学员只学了一半，这个章节也已经有人学习，不能算入清单。

## 每个章节只问一个问题

外层查询读 `lessons`，内层查询检查是否存在 `lesson_progress.lesson_id = l.id` 的记录。由于内层引用外层当前章节的编号，这是一条**相关子查询**。`EXISTS` 只关心能否找到行，写 `SELECT 1` 就足够。`NOT EXISTS` 反过来，只保留没有匹配记录的章节。

<SqlLesson id="subqueries" />

预期返回 **7 个章节**，编号依次为 3、4、5、6、7、9、10。检查 `lesson_progress` 会发现 8 条进度只涉及章节 1、2、8，每章可有多名学员。

如果漏掉 `WHERE p.lesson_id = l.id`，所有章节都在判断同一件事，即整张进度表中有没有任何一行。只要表非空，结果就会是 0 行。

## 动手比较两种子查询

现在换个问题，哪些章节评分高于全站平均分？这个内层查询只要返回一个值，适合放在比较运算符右侧。

::: details 参考答案
```sql
SELECT id, title, score
FROM lessons
WHERE score > (SELECT AVG(score) FROM lessons)
ORDER BY score DESC, id;
```

平均分为 92.5，编号 3、5、9、2、6 的章节高于平均分。内层不再依赖外层行，可以单独运行核算这个均值。
:::

若将原来的存在性判断改成 `NOT IN`，遇到含空值的子查询会怎样？回顾 [NULL 与三值逻辑](./null)。

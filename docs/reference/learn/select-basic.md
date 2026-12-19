<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 02 · 第一条 SQL

推荐栏最多能放 10 个章节，只展示评分达到 90 分的内容。需要返回标题、分类和分数，并让分数最高的排在最前。

## 从输入到输出

`lessons` 表有 10 行，`score` 是章节的评分。按下面的顺序理解这条查询，先弄清哪些行参与计算，再关心最后展示什么。

1. `FROM lessons` 选定章节表。
2. `WHERE score >= 90` 保留达到门槛的行，等于 90 也算。
3. `SELECT` 投影出三列。可以写 `score AS points` 给输出列取别名。
4. `ORDER BY score DESC, id` 先按分数降序，同分按编号升序。
5. `LIMIT 10` 给结果设置行数上限。

<SqlLesson id="select-basic" />

结果只有 **8 行**。前 3 行依次是「窗口函数」97、「事务隔离」96、「MVCC 原理」95。最后一行是「约束与数据建模」90。`LIMIT` 不会补出另外两行。

## 动手改一处条件

想知道各章离满分还差多少，在 `SELECT` 中增加表达式 `100 - score AS gap`，再把门槛改成「超过 90 分」，观察行数和第一行的变化。

::: details 参考答案
```sql
SELECT title, score, 100 - score AS gap
FROM lessons
WHERE score > 90
ORDER BY score DESC, id
LIMIT 10;
```

共 7 行。首行是「窗口函数」，`gap` 为 3。`AS` 只给结果命名，不会更改表结构。
:::

继续在[订单数据集](/reference/exercises/?id=first-order)练习字段选择与排序。

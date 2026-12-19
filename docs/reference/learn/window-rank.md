<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 13 · 窗口函数

比赛成绩为 95、95、90、80。两个人并列第一时，90 分应该排第二还是第三？先选好排名规则，再讨论取前几名。

## 保留每行，同时与其他行比较

窗口函数通过 `OVER` 指定如何观察一组行。这个示例特地准备两条同分记录，`WINDOW score_order` 给按分数降序的窗口取了名字。`ROW_NUMBER` 和 `LAG` 还用学员编号确定同分时的先后。

<SqlLesson id="window-rank" />

| id | 分数 | seq | place | tier | previous |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 95 | 1 | 1 | 1 | NULL |
| 2 | 95 | 2 | 1 | 1 | 95 |
| 3 | 90 | 3 | 3 | 2 | 95 |
| 4 | 80 | 4 | 4 | 3 | 90 |

`ROW_NUMBER` 逐行编号。`RANK` 留出并列占用的名次。`DENSE_RANK` 按不同分数连续编号。`LAG` 看上一行，`LEAD` 看下一行。若把唯一的 `id` 也写入 `RANK` 的窗口排序，两条 95 分的记录就不再并列。

## 动手选出每类评分最高的章节

将样例切回 `lessons`。使用 `PARTITION BY category` 在每个分类内独立排名，再用外层查询筛选第一名。并列的第一名都要保留。

::: details 参考答案
```sql
WITH ranked AS (
  SELECT id, title, category, score,
         DENSE_RANK() OVER (
           PARTITION BY category ORDER BY score DESC
         ) AS category_rank
  FROM lessons
)
SELECT id, title, category, score
FROM ranked
WHERE category_rank = 1
ORDER BY id;
```

共有 6 个分类，返回编号 2、3、5、6、7、10。若业务规定每类只允许一条，可用 `ROW_NUMBER() OVER (PARTITION BY category ORDER BY score DESC, id)`。
:::

做累计统计时，还要考虑同分行是否一起计入。可继续查看[窗口帧与分组 Top-N](/matrix/sql-dialects/window-topn)。

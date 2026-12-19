<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 04 · 排序与分页

排行榜每页显示 3 个章节。用户已经看过第一页的 97、96、95 分，现在要看第二页。

## 指定完整的顺序

`DESC` 表示降序，`ASC` 表示升序。同一分数下再按唯一的 `id` 排序，让每一行在固定数据集上都有确定的位置。`OFFSET 3` 跳过排在最前面的 3 行，然后 `LIMIT 3` 最多取 3 行。

<SqlLesson id="pagination" />

| 排名 | 编号 | 标题 | 分数 |
| ---: | ---: | --- | ---: |
| 4 | 2 | JOIN 与关系 | 94 |
| 5 | 6 | CTE 与递归查询 | 93 |
| 6 | 10 | 查询计划诊断 | 92 |

## 从上次读到的位置继续

如果第一页加载后有新的高分记录插到最前面，继续跳过 3 行可能再次看到原来的末行。可以记住最后一条记录的排序键，作为下一页的游标。

```sql
SELECT id, title, score
FROM lessons
WHERE score < 95 OR (score = 95 AND id > 9)
ORDER BY score DESC, id ASC
LIMIT 3;
```

上页的末行是 95 分、编号 9。分数降序，所以接下来取更低分。同分时编号升序，要取更大编号。只写 `score < 95` 会跳过尚未展示的并列记录。游标分页也无法保证修改排序键后仍看到同一个快照。

## 动手翻到第三页

用第二页的末行更新游标，再与 `LIMIT 3 OFFSET 6` 的结果对照。

::: details 参考答案
新条件是 `score < 92 OR (score = 92 AND id > 10)`。第三页的编号为 4、7、8，分别是 91、90、89 分。
:::

[比较不同产品的分页方式](/matrix/sql-dialects/pagination)。

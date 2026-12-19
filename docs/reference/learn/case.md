<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 07 · 条件表达式

准备把章节分成三档。95 分及以上是「精选」，90 到不足 95 分是「推荐」，其余是「常规」。怎样确保 95 分只进一个档位？

## 先写更严格的条件

`CASE` 从上往下检查 `WHEN`，返回首个命中分支的 `THEN` 值。把 `score >= 95` 放在 `score >= 90` 之前，95 分就优先命中「精选」。如果省略 `ELSE`，所有条件都不成立时会返回 `NULL`。

<SqlLesson id="case" />

预期「窗口函数」97 和「MVCC 原理」95 都是精选。「JOIN 与关系」94 和「约束与数据建模」90 都是推荐。「SELECT 与过滤」88 是常规。交换两个 `WHEN` 后再看 95 分与 97 分，检查第一条规则是否覆盖了第二条。

## 动手把标签变成数量

这次统计所有章节，不再限制五个样本。要求输出一行，分别给出精选、推荐、常规的数量。把每个条件表达式的结果改成 1 或 0，再对它们求和。

::: details 参考答案
```sql
SELECT SUM(CASE WHEN score >= 95 THEN 1 ELSE 0 END) AS featured,
       SUM(CASE WHEN score >= 90 AND score < 95 THEN 1 ELSE 0 END) AS good,
       SUM(CASE WHEN score < 90 THEN 1 ELSE 0 END) AS regular
FROM lessons;
```

结果是 3、5、2，总计 10。三个独立的 `CASE` 分别计算，所以中间档还要显式排除高分。这里的 `score` 有非空约束。若允许缺考，建议额外统计 `IS NULL` 的人数。
:::

继续看[条件聚合与分桶](/matrix/sql-dialects/aggregation)。

<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 16 · 视图与临时表

推荐页要随评分变化即时更新，日结报表则要保留当时的名单。两份名单一开始都筛选 90 分及以上的章节。随后一个章节从 88 分上调到 90 分，两份名单还能一样吗？

## 分清查询定义和结果副本

1. `CREATE TEMP TABLE … AS SELECT` 复制当前数据，让实验只修改临时副本。
2. `CREATE TEMP VIEW` 保存筛选定义。读取视图时，根据底层表当时可见的数据求值。
3. 另一张临时表 `demo_snapshot` 接收创建时的查询结果，之后不会跟随原表同步。

<SqlLesson id="views" />

结果是 `live_count = 9`，`snapshot_count = 8`。编号 1 的「SELECT 与过滤」在改分后满足条件，只有视图能看到这次变化。两张临时表和视图在示例结尾清理，`lessons` 保留原来的分数。

这里演示的是一次性结果副本。它没有定时刷新、持久保存或自动跟踪变更的能力。若日结数据需要跨连接保留，应设计持久的报表表，并记录统计日期和批次。

## 动手找出新增的章节

把最后统计两组数量的 `SELECT` 替换成集合差运算，保留前面的临时对象创建和结尾清理。

::: details 参考答案
```sql
SELECT id FROM temp.demo_recommended
EXCEPT
SELECT id FROM temp.demo_snapshot;
```

只得到编号 1。再把原来的改分条件改成 `WHERE id = 2`，该章节原本就有 94 分，调整为 90 分仍满足推荐条件，差集变为空。
:::

复习[集合运算](./sets)，试着写出相反方向的差集来查找被移出推荐的章节。

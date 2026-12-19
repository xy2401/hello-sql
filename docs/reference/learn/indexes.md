<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 18 · 索引与执行计划

「SQL 基础」页面总要按评分从高到低列出章节。已知有一个按分类建立的索引，是否还要单独排序？观察执行计划，比只看一次查询的耗时更容易回答这个问题。

## 在同一份数据上只改变索引

`EXPLAIN QUERY PLAN` 让 SQLite 描述读取路径。先在临时副本上建立分类索引，再增加按分类和分数降序排列的组合索引。两次查询中的筛选和排序完全相同。

<SqlLesson id="indexes" />

查看两组结果的 `detail` 列。本站预置数据下会看到以下差异。

| 计划 | 如何找到分类 | 如何排序 |
| --- | --- | --- |
| 只有分类索引 | 使用 `demo_category` 搜索 | 额外出现 `USE TEMP B-TREE FOR ORDER BY` |
| 添加组合索引后 | 使用 `demo_category_score` 搜索 | 不再出现额外排序步骤 |

组合索引先按 `category` 排列，同一分类内再按 `score DESC` 排列。固定分类之后，就有机会顺着索引读取所需顺序。`title` 没有包含在这个索引里，取标题仍可能访问表记录。

## 动手改变排序键

把两处 `ORDER BY score DESC` 都换成 `ORDER BY title`，再对比执行计划。为什么分数索引无法提供标题顺序？

::: details 参考答案
同一分类内，分数顺序与标题顺序之间没有保证。把第二个索引的字段列表改成 `(category, title)` 再观察。这个索引仍需要额外存储空间，更新标题也会维护索引。

本例只有 10 行，计划可能随数据库版本、数据分布和统计信息改变。不能仅凭一次计时推算线上加速比例。
:::

试试 [B+ 树与范围检索](/reference/internals/indexes)，改变每页容量和区间宽度，再对照 [SQLite 执行计划](/products/sqlite/syntax/explain) 与[跨数据库调优](/matrix/sql-dialects/explain)。

---
aside: false
---

<script setup>
import JoinVisualizer from './JoinVisualizer.vue';
</script>

# 连接如何配对

客户 1 有两张订单，客户 3 没有订单，订单 104 中的客户 4 没有出现在本次导出的客户清单中。先猜一猜，保留全部客户会得到几行？在结果中选择一行，追溯两侧的来源。

<JoinVisualizer />

## 为什么计数不同

使用 LEFT JOIN 时，客户 3 在右侧没有匹配记录，仍然会出现一行。此时 `COUNT(*)` 把这行算进去，`COUNT(o.id)` 跳过空订单号。尝试关闭第二笔订单，再把客户 3 与其他客户的计数对照。

如果只取订单 102，试着分别把条件放入 `ON` 和 `WHERE`。前者限制能匹配的订单，后者在配对后筛选，可能删除原本保留的客户。

## 连接算法和结果语义

同一种连接语义可以有不同执行方式。嵌套循环逐行查找另一侧的匹配项，索引能降低每次查找的成本。哈希连接先按等值键建立查找表，再从另一侧探测。归并连接同时推进两侧有序输入，相等键有重复时依然要列出所有匹配组合。上图展示的是结果语义，实际算法需要看执行计划。

继续阅读 [PostgreSQL 表表达式](https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-JOIN) 或用 [第 9 课的报名记录](/reference/learn/join-left) 验证外连接计数。

---
aside: false
pageClass: sample-data-ops-page
---

<script setup>
import EngineComparison from './EngineComparison.vue';
</script>

# 三种引擎实测

挑一个问题，在任意两种引擎中运行，比较返回行与字段。每个按钮只启动所选的本地引擎，查询完成后释放临时库。各引擎初始化成本不同，单次耗时不适合用来排名。

<EngineComparison />

## 继续验证

- [空值排序与游标分页](./sql-dialects/pagination) 讨论同分、空值与下一页边界。
- [窗口函数与分组 Top-N](./sql-dialects/window-topn) 比较多种引擎筛选组内前几名的写法。
- [执行计划](./sql-dialects/explain) 说明怎样看预估行数、扫描与排序。
- [查询案例库](/reference/examples/) 可按产品或主题查找采集记录和手册示例。

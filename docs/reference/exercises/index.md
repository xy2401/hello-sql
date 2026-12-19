---
aside: false
sidebar: false
pageClass: exercise-page
description: 在 SQLite 临时库中完成从查询、窗口函数到库存更新和订单对账的练习，使用两组数据自动判题。
---

<script setup>
import SqlExercise from '../../.vitepress/theme/components/SqlExercise.vue'
</script>

# SQL 在线练习

<SqlExercise />

## 按难度学习

| 阶段 | 本阶段的任务 | 复习材料 |
| --- | --- | --- |
| 入门 · 20 题 | 写一条查询，处理空值、日期和分页 | [条件查询](/reference/learn/filter) · [常用函数](/reference/learn/functions) |
| 基础 · 25 题 | 明确每行代表的对象，避免连接带来的重复统计 | [聚合](/reference/learn/aggregate) · [连接](/reference/learn/join-left) |
| 进阶 · 25 题 | 比较两组客户，计算排名、间隔和累计金额 | [集合运算](/reference/learn/sets) · [窗口函数](/reference/learn/window-rank) |
| 高级 · 15 题 | 补齐日期、处理并列、验证写入后的表状态 | [递归查询](/reference/learn/cte) · [写入与更新](/reference/learn/writes) |
| 实战 · 15 题 | 从订单与支付记录出发，核对金额和指标 | [订单对账](/reference/projects/) · [方言对比](/matrix/sql-dialects/) |

## 判题规则

- 每次在浏览器内新建 SQLite 临时库。**运行**只看样例结果，**提交判题**再检查一组扩展数据。只有点击按钮或使用快捷键才会执行你输入的代码。
- 每题提交一条 SQL，允许使用 CTE。按预期的列名和列顺序输出，列名忽略大小写。除标注「按序」的题目外，行顺序不限。重复行要保留，`NULL`、空字符串和数字 0 分开比较，数值误差小于 `0.0000001` 时视为相等。
- 查询题只允许读取。写入题只能修改指定表，判题比较整张表执行后的内容。每次最多展示 200 行，超过 10 秒会中止。切题、重新运行都不会修改实验台数据。
- 本浏览器记录提交进度、错题、收藏和上次打开的题目。重新提交通过后会移出错题集。编辑草稿只在当前页面保留。

想查看建表语句或设计一份业务报表？打开 [电商数据字典](/reference/datasets/) 或 [订单对账与经营分析](/reference/projects/)。

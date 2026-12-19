<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 06 · 常用函数

教务员要在学员注册七天后回访。名单上显示姓名、邮箱前缀、回访日和注册月份。先看第一条原始记录，小陈的邮箱是 `chen@example.test`，注册日是 2026 年 2 月 1 日。

## 逐层拆开表达式

- `instr(email, '@')` 找到第一个分隔符在字符串中的位置。SQLite 的第一个字符位置是 1。
- `substr(email, 1, 位置 - 1)` 从开头截取用户名。`lower` 将这里的英文字母转为小写。
- `date(created_at, '+7 days')` 从注册日期向后推七天。
- `strftime('%m', created_at)` 生成月份文本，例如 `'02'`。`CAST(... AS INTEGER)` 将它转换为数字 2。

<SqlLesson id="functions" />

| 姓名 | 邮箱前缀 | 回访日 | 注册月 |
| --- | --- | --- | ---: |
| 小陈 | chen | 2026-02-08 | 2 |
| Grace | grace | 2026-02-10 | 2 |
| 王宁 | wang | 2026-02-19 | 2 |

这里假设每个邮箱都合法。若查不到 `@`，`instr` 会返回 0。可先用 `WHERE instr(email, '@') > 1` 筛出有前缀的记录，再单独核查其余异常输入。

## 动手统计平均注册间隔

以 `'2026-02-15'` 为观察日，计算三名学员已经注册了多少天，再求平均并四舍五入到一位小数。用 `julianday` 可以把这两个日期放在同一个以天为单位的坐标上。

::: details 参考答案
```sql
SELECT ROUND(AVG(julianday('2026-02-15') - julianday(created_at)), 1)
       AS mean_days
FROM users
WHERE role = 'student';
```

三人的间隔为 14、12、3 天，均值为 9.7 天。这里用固定的观察日，便于每个人复现相同结果。
:::

更多统计方法见[聚合与分组](./aggregate)。

<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 05 · NULL 与三值逻辑

运营同事要排除一份名单。名单里有编号 2，还有一项没有填编号。为什么 `NOT IN` 连编号 1 都可能过滤掉？

## 先把条件放进输出列

`NULL` 表示缺失或未知。把条件写在 `SELECT` 中，可以直接观察判断返回的值。在这个 SQLite 示例中，1 表示真，0 表示假，`NULL` 表示未知。`WITH … VALUES` 在当前语句内临时给出三行测试数据。

<SqlLesson id="null" />

| id | outside | missing | display_id |
| ---: | ---: | ---: | ---: |
| 1 | NULL | 0 | 1 |
| 2 | 0 | 0 | 2 |
| NULL | NULL | 1 | 0 |

`1 NOT IN (2, NULL)` 可以理解成「1 不等于 2，并且 1 不等于未知编号」。前半句为真，后半句未知，合起来仍然未知。`WHERE` 只保留判断为真的行，所以上述三行都无法通过这个条件。

判断是否缺失使用 `IS NULL`。`COALESCE(id, 0)` 只在展示时替换空值。除非业务约定 0 专门代表缺失，否则不要把替换后的值拿去关联真实用户。

## 动手排除已确认的编号

规则改为「只接受编号明确、且未命中任何已知禁用编号的学员」。把候选项和排除名单分别做成两张临时结果表，再用 `NOT EXISTS` 检查是否命中。

::: details 参考答案
```sql
WITH candidates(id) AS (VALUES (1), (2), (NULL)),
     blocked(id) AS (VALUES (2), (NULL))
SELECT c.id
FROM candidates AS c
WHERE c.id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM blocked AS b WHERE b.id = c.id);
```

只有编号 1 通过。若删掉 `c.id IS NOT NULL`，没有编号的候选人也会被保留。
:::

接着可看[子查询与存在性判断](./subqueries)。

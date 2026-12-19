<script setup>
import SqlLesson from '../../.vitepress/theme/components/SqlLesson.vue'
</script>

# 19 · JSON 与半结构化数据

资源目录里有视频、文章和测验。视频带两个标签，文章明确填写了空数组，测验没有提供标签字段。需要把每个标签展开成一行，同时保留没有标签的资源。

## 先取字段，再展开数组

`json_extract(doc, '$.kind')` 读取资源类型。`json_each(doc, '$.tags')` 把标签数组转换为能连接的行，`key` 是数组下标，`value` 是当前元素。对于这里的空数组和缺失路径，展开后没有匹配记录，`LEFT JOIN` 会保留原资源。

<SqlLesson id="json" />

| id | kind | tags_type | tag |
| ---: | --- | --- | --- |
| 1 | 视频 | array | SQL |
| 1 | 视频 | array | 索引 |
| 2 | 文章 | array | NULL |
| 3 | 测验 | NULL | NULL |

只看最后一列，无法分辨文章和测验的差别。`json_type` 能识别字段是否存在。还可以尝试添加 `'{"kind":"直播","tags":null}'`，观察 JSON 中显式写入的 `null` 与 SQL 的 `NULL` 有何区别。

## 动手统计标签数量

保留 `WITH resources` 和原有连接，将输出改成每种资源一行。假定数组中的标签都是非空字符串。

::: details 参考答案
```sql
SELECT r.id, COUNT(t.value) AS tag_count
FROM resources AS r
LEFT JOIN json_each(r.doc, '$.tags') AS t ON TRUE
GROUP BY r.id
ORDER BY r.id;
```

三条原始资源的标签数量分别为 2、0、0。若数组中的 JSON 空值也要计作一个位置，可改为统计 `t.key`。直接使用 `COUNT(*)` 会多算外连接补出的空行。
:::

[比较 JSON 与数组在其他引擎中的展开方法](/matrix/sql-dialects/json-arrays)。

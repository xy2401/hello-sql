# PGlite 与 PostgreSQL

PGlite 让 PostgreSQL 在浏览器里运行。这里用 JSONB 做一个容易忽略的实验，看看从 JSON 文档取出分数后，排序用的是文本还是数值。

## 筛选章节

打开 [PGlite 的 JSONB 示例](/playground/pglite?example=jsonb-query)，点击「运行」。预置查询把每个章节转换成 JSONB 文档，再用 `@>` 判断文档是否包含 `{"category":"SQL 基础"}`。

初始数据应依次返回「JOIN 与关系」94 分、「聚合与分组」89 分和「SELECT 与过滤」88 分。把筛选值换成「性能」再运行，结果应为 92 和 91。

## 为什么要转换类型

`->>` 提取的是文本。预置数据中恰好都是两位数，很难看出按文本排序的问题。在新查询标签中试试以下数据。

```sql
WITH scores(doc) AS (
  VALUES ('{"score":9}'::jsonb), ('{"score":100}'::jsonb)
)
SELECT doc ->> 'score' AS score_text,
       (doc ->> 'score')::numeric AS score_number
FROM scores
ORDER BY score_number DESC;
```

按 `score_number` 降序，100 在 9 前面。把最后一行换成 `ORDER BY (doc ->> 'score') COLLATE "C" DESC;`，这时比较的是字符顺序，9 排在 100 前面。

## 工作区与服务端的差别

本站的查询标签共用同一实例。临时模式使用 `memory://`，本地持久工作区使用 `idb://`，通过 [IndexedDB](/products/indexeddb/) 保存数据目录。验证连接池、跨会话锁等待或主从复制需要独立的 [PostgreSQL 服务](/products/postgresql/)。

可查阅 [PostgreSQL JSON 操作符](https://www.postgresql.org/docs/current/functions-json.html) 与 [PGlite 文件系统](https://pglite.dev/docs/filesystems)。

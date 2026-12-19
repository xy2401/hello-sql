# 聚合、分桶、关联与窗口函数

本页整理 SQLite 3.30 ～ 3.53 在条件聚合、动态类型时间分桶补零、关联与手动递归防环以及窗口函数中的高频标准写法。

## 1. 条件聚合与递归时间轴分桶 {#aggregation}

跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)。

- **条件聚合与近似去重**：3.30.0+ 原生支持 `COUNT(*) FILTER (WHERE ...)`；无内置 HyperLogLog 近似去重函数。
- **时间戳存储统一与分桶补零**：SQLite 采用动态类型亲和性，**切忌在同一时间列中混存 ISO-8601 文本字符串与 Unix 整数时间戳**（文本与数字比较大小会按存储类优先级错位）！若统一存 Unix 秒级整数，按 15 分钟（900 秒）分桶并补零写法如下：

```sql
-- 使用 Unix 秒级时间戳按 900s (15 分钟) 整除分桶，并用递归 CTE 补齐无数据刻度
WITH RECURSIVE spine(bucket_epoch) AS (
  SELECT unixepoch('2026-10-01T00:00:00Z')
  UNION ALL
  SELECT bucket_epoch + 900
  FROM spine
  WHERE bucket_epoch + 900 < unixepoch('2026-10-01T06:00:00Z')
),
agg AS (
  SELECT
    (ts_epoch / 900) * 900 AS bucket_epoch,
    COUNT(*) AS total_cnt,
    COUNT(*) FILTER (WHERE level = 'ERROR') AS err_cnt
  FROM app_events
  WHERE ts_epoch >= unixepoch('2026-10-01T00:00:00Z')
    AND ts_epoch <  unixepoch('2026-10-01T06:00:00Z')
  GROUP BY 1
)
SELECT
  datetime(spine.bucket_epoch, 'unixepoch') AS bucket_utc,
  COALESCE(agg.total_cnt, 0) AS total_cnt,
  COALESCE(agg.err_cnt, 0) AS err_cnt
FROM spine
LEFT JOIN agg USING (bucket_epoch)
ORDER BY spine.bucket_epoch;
```

---

## 2. 关联边界与手动递归防环 {#joins}

跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)。

- **`FULL OUTER JOIN` 与横向关联限制**：SQLite 3.39.0+ 已原生支持 `RIGHT JOIN` 与 `FULL OUTER JOIN`；但**不支持通用 `LATERAL` 子查询**（仅 `json_each` 等表值函数天然允许引用左侧表列）。
- **递归 CTE 手动防环**：必须写 `WITH RECURSIVE`，无 `CYCLE` 子句；遍历可能含脏环的图结构时，通过拼接路径串并用 `instr` 过滤已访问节点：

```sql
-- 手动维护路径串的防环递归 CTE
WITH RECURSIVE folder_tree(id, parent_id, name, depth, visited) AS (
  SELECT id, parent_id, name, 1, '/' || id || '/'
  FROM folders
  WHERE parent_id IS NULL
  UNION ALL
  SELECT f.id, f.parent_id, f.name, t.depth + 1, t.visited || f.id || '/'
  FROM folders AS f
  INNER JOIN folder_tree AS t ON f.parent_id = t.id
  WHERE t.depth < 20 AND instr(t.visited, '/' || f.id || '/') = 0
)
SELECT id, name, depth FROM folder_tree;
```

---

## 3. 完整窗口帧与分组 Top-N {#window}

跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

- **窗口帧支持**：SQLite 完整支持 `ROWS`、`RANGE`、`GROUPS` 与 `EXCLUDE` 帧子句，不支持 `IGNORE NULLS` 与 `QUALIFY`；使用 `LAST_VALUE` 时务必显式声明帧到 `UNBOUNDED FOLLOWING`。
- **分组 Top-N**：使用子查询 + `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`：

```sql
-- 分组 Top-3 窗口过滤
SELECT folder_id, id, title, updated_at
FROM (
  SELECT folder_id, id, title, updated_at,
         ROW_NUMBER() OVER (PARTITION BY folder_id ORDER BY updated_at DESC, id DESC) AS rn
  FROM notes
)
WHERE rn <= 3;
```

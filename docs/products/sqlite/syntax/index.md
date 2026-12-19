# SQLite 常用查询与调优语法

SQLite 虽是单文件嵌入式引擎，但在 3.30 ～ 3.53 版本中已陆续补齐了窗口函数、`NULLS FIRST/LAST`、`FILTER`、`RETURNING`、`FULL OUTER JOIN` 与二进制 `JSONB`。本页汇总日常 SQL 写法与 SQLite 特有的动态亲和性、`INSERT OR REPLACE` 陷阱及 `FTS5` 检索要点（跨库对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测结果与 `EXPLAIN QUERY PLAN` 见 [示例数据操作](../sample-data-ops)，标准语句亦可在 [SQLite WASM 实验台](/playground/sqlite) 直接运行）。

## 1. 筛选、空值排序、混合大小写与行值游标 {#pagination}

- **`NULL` 排序与安全相等**：默认视 `NULL` 小于任何值，**`ASC` 置顶、`DESC` 置底**；SQLite 3.30.0+ 原生支持 `NULLS FIRST` / `NULLS LAST`。空值安全相等可写 `a IS b`（不等于写 `a IS NOT b`），3.39.0+ 亦支持标准全称 `IS NOT DISTINCT FROM`。
- **大小写混合规则（易错点）**：
  - `=` 默认使用 `BINARY` 排序规则，**严格区分大小写**（除非列或表达式加 `COLLATE NOCASE`）；
  - `LIKE` 默认对 **ASCII 英文字符（`A-Z`/`a-z`）不区分大小写**，但对非 ASCII 字符（如带重音拉丁字母）**依然区分大小写**！旧版 `PRAGMA case_sensitive_like` 已被官方标记弃用，区分大小写的模式匹配应改用 `GLOB 'Star*'`。
- **行值构造器游标分页**：原生支持 `(created_at, id) < (?, ?)` 行值比较，配合复合索引即可实现常数级延迟的深翻页：

```sql
-- 配套索引：CREATE INDEX idx_notes_cursor ON notes (folder_id, updated_at DESC, id DESC);
SELECT id, title, updated_at
FROM notes
WHERE folder_id = 7
  AND (updated_at, id) < ('2026-10-01T12:00:00Z', 4092)
ORDER BY updated_at DESC, id DESC
LIMIT 20;
```

---

## 2. 条件聚合与递归时间轴分桶 {#aggregation}

- **条件聚合**：3.30.0+ 原生支持 `COUNT(*) FILTER (WHERE ...)`；无内置 HyperLogLog 近似去重函数。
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

## 3. 关联边界、手动递归防环与窗口帧 {#joins-window}

- **`FULL OUTER JOIN` 与横向关联限制**：SQLite 3.39.0+ 已原生支持 `RIGHT JOIN` 与 `FULL OUTER JOIN`；但**不支持通用 `LATERAL` 子查询**（仅 `json_each` 等表值函数天然允许引用左侧表列）。
- **递归 CTE 手动防环**：必须写 `WITH RECURSIVE`，无 `CYCLE` 子句；遍历可能含脏环的图结构时，通过拼接路径串并用 `instr` 过滤已访问节点：
- **窗口函数**：完整支持 `ROWS`、`RANGE`、`GROUPS` 与 `EXCLUDE` 帧子句，不支持 `IGNORE NULLS` 与 `QUALIFY`；使用 `LAST_VALUE` 时务必显式声明帧到 `UNBOUNDED FOLLOWING`。

```sql
-- 1. 手动维护路径串的防环递归 CTE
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

-- 2. 分组 Top-3 窗口过滤
SELECT folder_id, id, title, updated_at
FROM (
  SELECT folder_id, id, title, updated_at,
         ROW_NUMBER() OVER (PARTITION BY folder_id ORDER BY updated_at DESC, id DESC) AS rn
  FROM notes
)
WHERE rn <= 3;
```

---

## 4. `JSONB`、`ON CONFLICT`（禁用 `REPLACE`）与 FTS5 {#json-upsert-fts}

- **JSON 提取与 3.45+ 二进制 `JSONB`**：
  - 支持 `doc->>'$.key'` 提取标量值（`->` 保留 JSON 字面量）；保留空数组父行展开写 `LEFT JOIN json_each(doc, '$.items')`。
  - SQLite 3.45.0+ 支持 `jsonb()` 二进制存储格式（`BLOB` 列），可省去重复文本解析开销；**注意 SQLite `JSONB` 的字节编码仅限 SQLite 内部函数使用，与 PostgreSQL `JSONB` 二进制格式互不兼容**。
- **头号写入红线：用 `ON CONFLICT DO UPDATE`，严禁误用 `INSERT OR REPLACE`**：
  - `INSERT OR REPLACE` 在遇到唯一冲突时的语义是**先整行 `DELETE` 再重新 `INSERT`**：这不仅会把未在语句中列出的列重置为默认值、改变隐式 `rowid`，在开启 `PRAGMA foreign_keys = ON` 时**还会直接触发子表的 `ON DELETE CASCADE` 级联删除**！
  - 幂等局部更新必须写 `INSERT ... ON CONFLICT(key) DO UPDATE SET ... RETURNING *`。
- **前缀 `LIKE` 与 FTS5 `trigram` 中文检索**：
  - 左前缀 `LIKE 'abc%'` 默认大小写不敏感，因此普通 `BINARY` B-tree 索引无法加速它，列或索引必须声明 `COLLATE NOCASE`！
  - 全文与任意子串搜索使用内置虚拟表 **FTS5**；开启 `tokenize = 'trigram'` 后，即使没有中文分词词典也能用倒排索引加速任意 **≥3 个字符**的中文 `MATCH` 或 `LIKE '%关键词%'`（注意 **1～2 字的短词无法构成三元组，会自动回退全表扫描**）。

```sql
-- 1. 正确的幂等 Upsert + RETURNING（保留原 rowid、未提及字段及外键子记录）
INSERT INTO kv_cache (cache_key, payload, hit_count, updated_at)
VALUES ('user:42', jsonb('{"role":"admin"}'), 1, unixepoch())
ON CONFLICT(cache_key) DO UPDATE
SET payload = excluded.payload,
    hit_count = kv_cache.hit_count + 1,
    updated_at = excluded.updated_at
RETURNING cache_key, json(payload) AS payload_json, hit_count;

-- 2. FTS5 trigram 加速中文及代码任意子串检索（>= 3 字符）
CREATE VIRTUAL TABLE notes_fts USING fts5(title, body, tokenize = 'trigram');
SELECT rowid, highlight(notes_fts, 1, '[', ']') AS snippet
FROM notes_fts
WHERE notes_fts MATCH '分布式事务'
ORDER BY rank
LIMIT 10;
```

---

## 5. 执行计划黄金命令：`EXPLAIN QUERY PLAN` {#explain}

- **区分 `EXPLAIN QUERY PLAN` 与裸 `EXPLAIN`**：
  - 在 SQLite 中单写 `EXPLAIN SELECT ...` 输出的是底层 VDBE 虚拟机的几十条汇编式字节码（如 `OpenRead`、`Rewind`、`Column`），不适合日常查索引；
  - 排查索引与排序**必须写 `EXPLAIN QUERY PLAN <sql>`**（SQLite 无内置算子级耗时的 `EXPLAIN ANALYZE`，在 `sqlite3` CLI 中可配合 `.eqp on` 与 `.timer on` 实测）。
- **核心诊断信号**：
  - 最优：`SEARCH table USING COVERING INDEX idx_name (...)`（覆盖索引，连表页都无需回读）；
  - 正常：`SEARCH table USING INDEX idx_name (col=? AND col2>?)`；
  - 警报：大表出现 `SCAN table`（全表扫描）或 `USE TEMP B-TREE FOR ORDER BY`（排序列未能复用索引顺序，触发临时 B-tree 排序）。

```sql
EXPLAIN QUERY PLAN
SELECT id, title
FROM notes
WHERE folder_id = 7 AND (updated_at, id) < ('2026-10-01T12:00:00Z', 4092)
ORDER BY updated_at DESC, id DESC
LIMIT 20;
```

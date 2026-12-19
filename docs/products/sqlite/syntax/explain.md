# 执行计划与调优红线

本页整理 SQLite 排查索引命中与排序开销时的黄金命令 `EXPLAIN QUERY PLAN` 与核心诊断信号。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，实测计划与耗时见 [SQLite 示例数据操作](../sample-data-ops)，亦可直接在 [SQLite WASM 实验台](/playground/sqlite) 运行验证。

## 1. 黄金命令：`EXPLAIN QUERY PLAN`（非裸 `EXPLAIN`）{#explain}

::: warning 区分 `EXPLAIN QUERY PLAN` 与裸 `EXPLAIN`
在 SQLite 中单写 `EXPLAIN SELECT ...` 输出的是底层 **VDBE 虚拟机**的几十条汇编式字节码（如 `OpenRead`、`Rewind`、`Column`），不适合日常查索引；排查索引与排序**必须写 `EXPLAIN QUERY PLAN <sql>`**！
:::

- **实测耗时配合**：SQLite 无内置算子级耗时的 `EXPLAIN ANALYZE`；在 `sqlite3` CLI 中可同时开启 `.eqp on` 与 `.timer on` 查看查询计划与墙钟耗时。

```sql
EXPLAIN QUERY PLAN
SELECT id, title
FROM notes
WHERE folder_id = 7 AND (updated_at, id) < ('2026-10-01T12:00:00Z', 4092)
ORDER BY updated_at DESC, id DESC
LIMIT 20;
```

---

## 2. 核心诊断信号清单

拿到 `EXPLAIN QUERY PLAN` 输出后，优先关注以下三档访问路径信号：

1. **最优：`SEARCH table USING COVERING INDEX idx_name (...)`**：完全走覆盖索引，连主表数据页都无需回读。
2. **正常：`SEARCH table USING INDEX idx_name (col=? AND col2>?)`**：按复合索引定位目标范围后再回表取其余列。
3. **警报：`SCAN table` 或 `USE TEMP B-TREE FOR ORDER BY`**：大表出现 `SCAN table` 表示全表扫描；出现 `USE TEMP B-TREE FOR ORDER BY` 说明排序列未能复用索引顺序，触发了临时 B-tree 排序（可检查索引列顺序、升降序方向或 `COLLATE NOCASE` 是否与查询一致）。

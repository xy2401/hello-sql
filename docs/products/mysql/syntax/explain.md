# 执行计划与调优红线

本页整理 MySQL 8.0 / 8.4 LTS 排查慢查询时的黄金剖析命令、核心诊断指标与全局 Top SQL 定位方式。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测计划与耗时见 [MySQL 示例数据操作](../sample-data-ops)。

## 1. 预估计划 vs 实测剖析 {#explain}

- **静态预估计划（不执行语句）**：`EXPLAIN <sql>` 或 `EXPLAIN FORMAT=JSON <sql>`。
- **真实执行剖析（黄金命令）**：MySQL 8.0.18+ **`EXPLAIN ANALYZE <sql>`**（默认输出树状算子每个迭代器的 `actual time`、`rows` 与 `loops`；MySQL 8.4 亦支持 `EXPLAIN ANALYZE FORMAT=JSON`）。

::: warning 写操作安全红线
`EXPLAIN ANALYZE` 会**真实执行查询及支持的写语句**；若在测试环境对 DML 做实测剖析，务必包裹在 `START TRANSACTION; ... ROLLBACK;` 中防止污染数据。
:::

```sql
-- 真实执行计划剖析（输出每个迭代器的 actual time / rows / loops）
EXPLAIN ANALYZE
SELECT id, title, created_at
FROM articles
WHERE status = 'published'
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

---

## 2. 核心诊断指标与全局慢查询定位

拿到执行计划后，优先按以下三项核验索引命中与额外开销：

1. **看 `type`（访问类型）**：`const` / `eq_ref` / `ref` / `range` 属于正常区间定位；出现 `index`（全索引扫描）或 `ALL`（全表扫描）需重点警惕。
2. **看 `key_len`（索引命中字节数）**：精确核验复合索引究竟命中了最左前缀的前几列——例如 `utf8mb4` 下 `VARCHAR(64)` 可空列占 `64 * 4 + 2 + 1 = 259` 字节，范围条件之后的列不会继续用于索引定位。
3. **看 `Extra`（附加信息）**：`Using index` 表示覆盖索引无需回聚簇索引；出现 `Using temporary` 或 `Using filesort` 需核对分组与排序键顺序。

线上全局排查 Top 资源消耗 SQL 时，优先查询 Performance Schema 摘要表：

```sql
SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,
       ROUND(AVG_TIMER_WAIT / 1e9, 2) AS avg_ms,
       SUM_ROWS_EXAMINED, SUM_ROWS_SENT
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;
```

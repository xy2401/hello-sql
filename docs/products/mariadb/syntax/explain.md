# 执行计划与调优红线

本页整理 MariaDB 排查慢查询时的黄金剖析命令 `ANALYZE FORMAT=JSON`、核心诊断字段与线上操作安全红线。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测计划与耗时见 [MariaDB 示例数据操作](../sample-data-ops)。

## 1. 静态预估 vs 真实执行剖析：`ANALYZE FORMAT=JSON` {#explain}

- **静态预估计划（不执行语句）**：与 MySQL 相同，使用 `EXPLAIN <sql>` 或 `EXPLAIN FORMAT=JSON <sql>`。
- **真实执行剖析（独立动词）**：在 MariaDB 中查看真实运行耗时与扫描行数的官方黄金命令是独立动词 **`ANALYZE FORMAT=JSON <sql>`**（或表格版 `ANALYZE <sql>`），**前面没有 `EXPLAIN` 关键字**！

::: warning 写操作安全红线
`ANALYZE <sql>` / `ANALYZE FORMAT=JSON <sql>` 会**真实执行目标语句**；对 `INSERT / UPDATE / DELETE` 等写语句做剖析时，务必包裹在 `START TRANSACTION; ... ROLLBACK;` 中！
:::

```sql
-- MariaDB 真实执行计划剖析
ANALYZE FORMAT=JSON
SELECT id, order_no
FROM orders
WHERE status = 'SHIPPED'
ORDER BY created_at DESC
LIMIT 20;
```

---

## 2. 核心诊断字段清单

拿到 `ANALYZE FORMAT=JSON` 输出后，优先对比以下四组预估与实测信号：

1. **扫描行数偏差（`rows` vs `r_rows`）**：对比优化器预估行数 `rows` 与引擎真实扫描行数 `r_rows`，判断统计信息是否失真或索引选择不当。
2. **过滤效率偏差（`filtered` vs `r_filtered`）**：对比预估过滤百分比 `filtered` 与真实保留百分比 `r_filtered`，识别回表后被大量丢弃的无效扫描。
3. **循环与耗时热点（`r_loops` 与 `r_total_time_ms`）**：重点检查嵌套循环中的 `r_loops` 放大倍数以及算子实测毫秒耗时 `r_total_time_ms`。
4. **内存缓冲与页 I/O（`r_buffer_size`、`pages_accessed` / `pages_read_time_ms`）**：核验临时表/连接缓冲占用及存储引擎实际访问页数与读页耗时。

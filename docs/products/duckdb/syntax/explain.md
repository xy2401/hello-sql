# 执行计划与调优红线

本页整理 DuckDB 排查分析查询慢、内存高或外部落盘时的黄金剖析命令、核心诊断信号与安全操作提醒。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，实测向量化算子树与耗时见 [DuckDB 示例数据操作](../sample-data-ops)。

## 1. 预估计划 vs 真实执行剖析 {#explain}

- **静态预估计划（不执行语句）**：`EXPLAIN <sql>` 查看逻辑优化与物理算子树而不执行。
- **真实执行剖析（黄金命令）**：**`EXPLAIN ANALYZE <sql>`** 真实运行查询并绘制带每个算子精确 CPU 累计耗时（秒）与实际流动行数（Rows）的树状剖析图；如需将指标导出给脚本自动分析，可开启 `PRAGMA enable_profiling = 'json';` 输出结构化 JSON 剖析树。

::: warning 写操作剖析提醒
`EXPLAIN ANALYZE` 会**真实执行 `INSERT / UPDATE / DELETE / MERGE`**！对写语句做耗时剖析时，务必放在 `BEGIN TRANSACTION; ... ROLLBACK;` 事务内，或在临时副本表上验证。
:::

```sql
EXPLAIN ANALYZE
SELECT category, COUNT(*) AS cnt, AVG(price) AS avg_price
FROM dim_products
WHERE price >= 10
GROUP BY ALL;
```

---

## 2. 核心诊断重点清单

阅读 `EXPLAIN ANALYZE` 向量化算子树时，优先检查以下关键信号：

1. **列裁剪与谓词下推（Projections & Filters Pushdown）**：
   - 观察最底层 `SEQ_SCAN` / `READ_PARQUET` 节点，确认只读取了查询真正引用的列，且过滤条件已下推至扫描层，借助 Zonemap（行组 min/max 统计）跳过了无关 Row Groups。
2. **Hash Join 构建侧顺序**：
   - 确认基数较小的一侧位于 `HASH_JOIN` 的 Build（右侧）分支，避免大表构建哈希表耗尽 `memory_limit` 触发外部落盘（Out-of-Core Spilling）。
3. **高基数精确去重与排序内存**：
   - 发现 `HASH_GROUP_BY` 或 `ORDER_BY` 成为主要耗时/内存瓶颈时，优先检查是否可用 `approx_count_distinct()` 替代精确 `COUNT(DISTINCT)`，或为临时目录配置 `SET temp_directory = '/path/to/fast-ssd';` 以承受超大数据集溢写。

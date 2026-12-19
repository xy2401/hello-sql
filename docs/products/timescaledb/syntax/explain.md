# 执行计划与调优红线

本页整理 TimescaleDB 超表慢查询的黄金剖析命令与三大时序专属核验项。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，容器实测超表查询与计划见 [TimescaleDB 示例数据操作](../sample-data-ops)。

## 1. 黄金命令与时序三大专属核验项 {#explain}

- **黄金命令**：`EXPLAIN (ANALYZE, BUFFERS, VERBOSE) <sql>`（继承 PostgreSQL 规则，写语句实测剖析务必包在 `BEGIN; ... ROLLBACK;` 中）。

::: warning 写操作安全红线
`EXPLAIN ANALYZE` 会**真实执行 `INSERT / UPDATE / DELETE`**！剖析写语句时必须包裹在显式事务内并 `ROLLBACK`。
:::

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT DISTINCT ON (device_id) device_id, ts, temperature
FROM sensor_readings
WHERE ts >= now() - INTERVAL '24 hours'
ORDER BY device_id, ts DESC;
```

---

## 2. 超表执行计划三大核验清单

1. **Chunk 裁剪是否生效**：
   - 检查 `Append` / `Custom Scan (ChunkAppend)` 下实际挂载的子表数量（如 `_hyper_1_18_chunk`），确认未命中的历史月份分块已被完全剪除；若绑定参数在运行期才确定范围，关注子计划旁是否标有 `(never executed)`。
2. **`SkipScan` 是否触发**：
   - 在 `DISTINCT ON (device_id)` 计划中确认出现 **`Custom Scan (SkipScan)`** 而非 `Unique -> Index Scan`；若未触发，检查是否存在精确匹配排序方向的 `(device_id, ts DESC)` 复合 B-tree 索引。
3. **列式压缩分块向量化扫描**：
   - 查询命中已压缩历史 Chunk 时，确认出现 **`Custom Scan (DecompressChunk)`** 且 `Segmentby` 过滤条件（如 `device_id = 42`）已下推到压缩批次元数据层，避免解压整块冷数据后再过滤。

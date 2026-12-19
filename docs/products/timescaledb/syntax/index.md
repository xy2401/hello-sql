# TimescaleDB 常用查询与调优语法

TimescaleDB 作为构建在 PostgreSQL 之上的时序数据库扩展，完整继承了 PostgreSQL 的 SQL 方言、事务、JSONB 与窗口语法（通用 SQL 细节见 [PostgreSQL 常用查询语法](/products/postgresql/syntax/)，横向对照见 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects)，容器实测超表查询与计划见 [示例数据操作](../sample-data-ops)）。本页聚焦超表（Hypertable）分区裁剪、`time_bucket_gapfill` 插值、可卷起 HyperLogLog 与 **SkipScan** 最新状态加速等时序专属能力。

## 1. 左闭右开时间窗裁剪与游标分页 {#pagination}

- **继承 PG 空值与类型规则**：`NULL` 默认 `ASC` 置底 / `DESC` 置顶，支持 `IS NOT DISTINCT FROM` 与行值游标 `(ts, device_id) < (:ts::timestamptz, :id::bigint)`。
- **Chunk 分区裁剪铁律**：超表按时间列自动切分为众多物理子表（Chunks）。所有查询必须在 `WHERE` 子句直接对分区时间列施加**无函数包裹的左闭右开范围 `ts >= :start AND ts < :end`**（若写成 `date(ts) = '2026-10-01'` 会阻断编译期/运行期 Chunk Exclusion，导致扫描全部历史分块！）。

```sql
-- 触发超表 Chunk 裁剪 + 复合索引游标分页（索引：(device_id, ts DESC)）
SELECT ts, device_id, cpu_pct, mem_bytes
FROM host_metrics
WHERE device_id = 1024
  AND ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-02 00:00:00Z'
  AND ts <  :cursor_ts::timestamptz
ORDER BY ts DESC
LIMIT 50;
```

---

## 2. `time_bucket_gapfill` 插值与可卷起 HLL {#aggregation}

- **原生空桶补零与插值（`time_bucket_gapfill`）**：
  - 无需手写 `generate_series` 左连接，`time_bucket_gapfill('15 min', ts, timezone => 'Asia/Shanghai')` 原生生成连续时间桶，并支持在同一层 `SELECT` 直接配搭 **`locf(avg(val))`（前向填充）**、**`interpolate(avg(val))`（线性插值）** 与 `COALESCE(count(*), 0)`！
  - **两条必知约束**：
    1. **`WHERE` 子句必须同时提供明确的时间下界与上界**（或在函数参数显式传入 `start` 与 `finish`），否则引擎拒绝生成无穷序列并报错；
    2. 查询给定的自定义起止边界仅决定裁剪窗口，**不会改变时间桶自身的自然对齐原点**（如需偏移对齐起点请使用 `offset` / `origin` 参数）。
- **可卷起近似去重（Toolkit HyperLogLog）**：在连续聚合（Continuous Aggregates）物化视图中，使用 `timescaledb_toolkit` 的 **`hyperloglog(32768, user_id)`** 存储预聚合草图，查询侧通过 **`distinct_count(rollup(hll_sketch))`** 即可跨任意时间跨度无损二次合并 UV（单次即席查询亦可直接用 `approx_count_distinct(user_id)`）。

```sql
-- 1. 原生 time_bucket_gapfill + 计数补 0 + 前向填充 locf() + 线性插值 interpolate()
SELECT
  time_bucket_gapfill('15 minutes', ts) AS bucket,
  COALESCE(COUNT(*), 0) AS sample_cnt,
  COUNT(*) FILTER (WHERE status_code >= 500) AS err_cnt,
  locf(AVG(voltage)) AS voltage_locf,
  interpolate(AVG(temperature)) AS temp_interpolated
FROM sensor_readings
WHERE device_id = 42
  AND ts >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-01 06:00:00Z'
GROUP BY bucket
ORDER BY bucket;

-- 2. 连续聚合物化视图中保存 HLL 草图并在查询侧任意时间粒度 rollup 上卷
SELECT
  time_bucket('1 day', bucket_1h) AS day_bucket,
  distinct_count(rollup(uv_sketch)) AS daily_approx_uv
FROM cagg_hourly_traffic
WHERE bucket_1h >= TIMESTAMPTZ '2026-10-01 00:00:00Z'
  AND bucket_1h <  TIMESTAMPTZ '2026-10-08 00:00:00Z'
GROUP BY day_bucket
ORDER BY day_bucket;
```

---

## 3. `DISTINCT ON` 与 SkipScan 最新状态查询（≥26× 加速） {#joins-window}

物联网与监控场景最高频的查询之一是“获取每台设备最新的一条心跳/读数”。在原生 PostgreSQL 中，对大表跑 `SELECT DISTINCT ON (device_id) ... ORDER BY device_id, ts DESC` 往往会顺序扫过每个设备名下的成千上万条历史索引项；而 TimescaleDB 在 B-tree `(device_id, ts DESC)` 索引之上实现了专用的 **`Custom Scan (SkipScan)`** 算子，每拿到一台设备的最新 1 行后直接在 B-tree 上跳跃定位到下一个不同 `device_id`，实测比常规索引全扫快 **26 倍以上**！

```sql
-- 必备复合索引：CREATE INDEX idx_sensor_device_ts ON sensor_readings (device_id, ts DESC);
-- 命中 Custom Scan (SkipScan) 极速取所有活跃设备的最新读数
SELECT DISTINCT ON (device_id)
  device_id, ts, temperature, voltage
FROM sensor_readings
WHERE ts >= now() - INTERVAL '24 hours'
ORDER BY device_id, ts DESC;
```

---

## 4. JSONB、幂等 Upsert 与列式压缩分块写入 {#json-upsert-fts}

- **JSONB 与全文检索**：完整继承 PostgreSQL `JSONB`（`@>` / `@?` 配 `jsonb_path_ops` GIN 索引）以及 `pg_trgm` / `tsvector`（详见 [PostgreSQL JSONB 与全文检索](/products/postgresql/syntax/#json-upsert-fts)）。
- **时序幂等 Upsert（补采与重放去重）**：超表上的唯一索引**必须包含时间分区列 `ts`**（例如 `UNIQUE (device_id, ts)`），因此幂等写入统一写 `INSERT INTO sensor_readings ... ON CONFLICT (device_id, ts) DO UPDATE SET ... RETURNING *`；批量重放前先按 `(ts, device_id)` 排序，既减少跨 Chunk 切换开销又避免行锁死锁。
- **压缩 Chunk（Columnstore）更新提示**：现代 TimescaleDB 已支持对启用列式压缩（`compress_segmentby = 'device_id'`, `compress_orderby = 'ts DESC'`）的历史 Chunk 执行直接 `INSERT` / `UPDATE` / `DELETE` / `ON CONFLICT`，但高频随机点改已压缩老分块会引发解压缩与重压缩写放大，设计上尽量将延迟修正控制在未压缩的热数据窗口内。

```sql
-- 超表唯一约束必须包含分区时间键 ts
INSERT INTO sensor_readings (ts, device_id, temperature, voltage)
VALUES ('2026-10-01T08:00:00Z', 42, 26.4, 3.31)
ON CONFLICT (device_id, ts) DO UPDATE
SET temperature = EXCLUDED.temperature,
    voltage = EXCLUDED.voltage
RETURNING device_id, ts, temperature;
```

---

## 5. 执行计划黄金命令与 Chunk 裁剪核验 {#explain}

- **黄金命令**：`EXPLAIN (ANALYZE, BUFFERS, VERBOSE) <sql>`（写语句必包在 `BEGIN; ... ROLLBACK;` 中）。
- **时序三大专属核验项**：
  1. **Chunk 裁剪是否生效**：检查 `Append` / `Custom Scan (ChunkAppend)` 下实际挂载的子表数量（如 `_hyper_1_18_chunk`），确认未命中的历史月份分块已被完全剪除（若绑定参数在运行期才确定范围，关注子计划旁是否标有 `(never executed)`）。
  2. **`SkipScan` 是否触发**：在 `DISTINCT ON (device_id)` 计划中确认出现 `Custom Scan (SkipScan)` 而非 `Unique -> Index Scan`。
  3. **列式压缩分块向量化扫描**：查询命中已压缩历史 Chunk 时，确认出现 `Custom Scan (DecompressChunk)` 且 `Segmentby` 过滤条件已下推到压缩批次元数据层。

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT DISTINCT ON (device_id) device_id, ts, temperature
FROM sensor_readings
WHERE ts >= now() - INTERVAL '24 hours'
ORDER BY device_id, ts DESC;
```

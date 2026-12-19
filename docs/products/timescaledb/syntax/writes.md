# 新增、更新、Upsert 与删除

本页整理 TimescaleDB 超表变更类语句（C / U / D）的常用写法，涵盖按时间有序批量上报、列式压缩 Chunk 更新边界、包含时间键的幂等 Upsert 以及基于 `drop_chunks()` 的零膨胀淘汰。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 按时间有序批量写入 {#insert}

高频监控与物联网上报建议按数百至数千行攒批 `INSERT`（或使用 `COPY`），并尽量让单批数据按分区时间列 `ts` 聚集，减少跨 Chunk 频繁切换与索引页抖动：

```sql
-- 批量上报传感器读数并返回写入确认
INSERT INTO sensor_readings (ts, device_id, temperature, voltage)
VALUES
  ('2026-10-01T08:00:00Z', 42, 26.4, 3.31),
  ('2026-10-01T08:00:15Z', 42, 26.5, 3.30)
RETURNING device_id, ts, temperature;
```

---

## 2. 更新与压缩 Chunk（Columnstore）写入边界 {#update}

- **热数据更新**：未压缩的热 Chunk 与普通 PostgreSQL 表一致，支持带时间窗过滤的 `UPDATE ... RETURNING`。
- **压缩 Chunk（Columnstore）更新提示**：现代 TimescaleDB 已支持对启用列式压缩（`compress_segmentby = 'device_id'`, `compress_orderby = 'ts DESC'`）的历史 Chunk 执行直接 `INSERT` / `UPDATE` / `DELETE` / `ON CONFLICT`，但高频随机点改已压缩老分块会引发解压缩与重压缩写放大，设计上尽量将延迟修正控制在未压缩的热数据窗口内。

```sql
-- 修正热数据窗口内的异常读数（务必带时间范围触发 Chunk 裁剪）
UPDATE sensor_readings
SET temperature = 26.2
WHERE device_id = 42
  AND ts = TIMESTAMPTZ '2026-10-01 08:00:00Z'
RETURNING device_id, ts, temperature;
```

---

## 3. 时序幂等 Upsert（补采与重放去重） {#upsert}

- **唯一约束必须包含分区时间键 `ts`**：超表上的唯一索引**必须包含时间分区列 `ts`**（例如 `UNIQUE (device_id, ts)`），因此幂等写入统一写 `INSERT INTO sensor_readings ... ON CONFLICT (device_id, ts) DO UPDATE SET ... RETURNING *`。
- **批量重放防死锁与跨 Chunk 抖动**：批量重放前先按 `(ts, device_id)` 排序，既减少跨 Chunk 切换开销又避免并发事务行锁死锁。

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

## 4. 安全删除与 `drop_chunks()` 整块淘汰 {#delete}

- **历史冷数据首选 `drop_chunks()`**：清理过期时序数据切忌直接跑全表 `DELETE FROM sensor_readings WHERE ts < ...`（会产生海量死元组与 Vacuum 压力）；一律使用 **`SELECT drop_chunks('sensor_readings', INTERVAL '90 days');`** 或配置自动保留策略（`add_retention_policy`），以物理删分块的方式毫秒级释放空间。
- **局部点删**：仅针对小范围错误上报做点删时，必须在 `WHERE` 中同时限定精准时间窗，避免扫描无关历史 Chunk。

```sql
-- 1. 零表膨胀淘汰 90 天前的完整历史 Chunk（推荐）
SELECT drop_chunks('sensor_readings', older_than => INTERVAL '90 days');

-- 2. 仅删除特定设备短时间窗内的脏数据
DELETE FROM sensor_readings
WHERE device_id = 42
  AND ts >= TIMESTAMPTZ '2026-10-01 08:00:00Z'
  AND ts <  TIMESTAMPTZ '2026-10-01 08:05:00Z'
RETURNING device_id, ts;
```

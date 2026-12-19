# 新增、更新、去重与删除

ClickHouse 是面向批量追加的列式 OLAP 引擎，不提供 OLTP 风格的行级锁与 `ON CONFLICT` / `RETURNING`。本页整理大批量写入、`ReplacingMergeTree` 幂等去重以及轻量删除与异步 Mutation 的安全用法。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 大批量追加写入 {#insert}

每次 `INSERT` 都会在磁盘生成至少一个新的 Data Part，高频单行写入会迅速触发 `Too many parts` 错误！生产写入务必在客户端或消息队列侧攒批（建议每批 1 万 ～ 10 万行），或在低延迟小批场景显式启用异步写入缓冲（`async_insert = 1`）：

```sql
-- 1. 常规批量写入
INSERT INTO span_logs (trace_id, service, duration_ms, ts)
VALUES
  ('009f8a12', 'payment', 42, '2026-10-01 12:00:00.120'),
  ('009f8a13', 'payment', 18, '2026-10-01 12:00:00.250');

-- 2. 高并发小批写入时启用服务端异步攒批（按需设置 wait_for_async_insert）
INSERT INTO span_logs (trace_id, service, duration_ms, ts)
SETTINGS async_insert = 1, wait_for_async_insert = 1
VALUES ('009f8a14', 'auth', 9, '2026-10-01 12:00:01.000');
```

---

## 2. 异步更新（Mutation）与适用边界 {#update}

ClickHouse 没有原地行级 `UPDATE`，标准 `ALTER TABLE ... UPDATE` 是**异步重写入整批受影响 Part 的重操作（Mutation）**，仅适合极低频的离线数据订正；业务需要频繁更新某主键状态时，一律改为追加新版本行（见下方 `ReplacingMergeTree` 模式）：

```sql
-- 仅限低频离线订正：异步重写匹配分区中的目标列（默认异步返回）
ALTER TABLE app_logs
UPDATE service = 'auth-v2'
WHERE service = 'auth' AND ts >= toDateTime('2026-10-01 00:00:00')
SETTINGS mutations_sync = 0;
```

---

## 3. `ReplacingMergeTree` 幂等去重模式 {#upsert}

- **引擎与版本列设计**：建表采用 **`ENGINE = ReplacingMergeTree(version_col, is_deleted_col) ORDER BY (tenant_id, doc_id)`**，追加写入新版本行，后台合并按 `ORDER BY` 键异步保留最大 `version_col`。
- **排序键不可变铁律**：**`ORDER BY` 排序键列绝对不可修改**，否则新旧键值不同永远无法合并！
- **查询侧强一致去重**：后台合并是异步的，查询时需强一致去重有两种标准模式：小范围剪枝查询用 `SELECT ... FROM t FINAL WHERE ...`，大扫描聚合用单趟 **`argMax(status, version_col)`**。

```sql
-- 1. 追加写入新版本行（实现幂等覆盖与逻辑删除）
INSERT INTO doc_changelog (tenant_id, doc_id, status, ver, is_deleted)
VALUES (101, 'doc-9001', 'PUBLISHED', 1760000120, 0);

-- 2. ReplacingMergeTree 单趟 argMax 查询最新状态（无需阻塞等待后台 Merge）
SELECT
  doc_id,
  argMax(status, ver) AS latest_status,
  max(ver) AS latest_ver
FROM doc_changelog
WHERE tenant_id = 101
GROUP BY doc_id
HAVING argMax(is_deleted, ver) = 0;
```

---

## 4. 轻量删除与整分区淘汰 {#delete}

- **整分区淘汰（零重写成本）**：按时间清理历史冷数据首选 `ALTER TABLE ... DROP PARTITION` 或配置表级 `TTL`，直接删除底层目录，几乎零 IO 开销。
- **按条件轻量删除（Lightweight Delete）**：偶发点删使用 `DELETE FROM tbl WHERE ...`（仅写入隐藏掩码列 `_row_exists = 0`，避免立即全量重写 Part）；切忌高频循环执行单行 `DELETE`。

```sql
-- 1. 零重写淘汰整个历史分区（推荐用于冷数据清理）
ALTER TABLE app_logs DROP PARTITION '202609';

-- 2. 偶发按条件轻量删除（仅标记掩码，后台合并时物理回收）
DELETE FROM app_logs
WHERE service = 'test-sandbox' AND ts < toDateTime('2026-10-01 00:00:00');
```

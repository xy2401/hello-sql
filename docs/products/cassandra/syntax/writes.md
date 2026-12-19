# 盲写 Upsert、LWT 与墓碑治理

本页整理 Cassandra 5.0 变更类操作（C / U / D）的工程准则，重点覆盖防 `NULL` 墓碑写入、局部列/集合/计数器更新、默认盲写 Upsert 与 LWT 轻量事务，以及安全删除与 `TTL` 治理。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，容器实测见 [Cassandra 示例数据操作](../sample-data-ops)。

## 1. 写入与防 `NULL` 墓碑红线 {#insert}

- **写 `NULL` 即产生墓碑（头号稳定性杀手）**：包括 ORM 框架把未赋值字段一并绑定为 `null` 在内，任何显式写入 `null` 的操作都会在 SSTable 中产生 Tombstone。**守则**：缺省字段在 `INSERT` 语句中**直接省略列名**，或在驱动 Prepared Statement 中显式绑定为 **`UNSET`** 状态。
- **JSON 直接写入**：支持 `INSERT INTO ... JSON '{...}' DEFAULT UNSET`（加上 **`DEFAULT UNSET`** 防止 JSON 中未出现的列被隐式覆写为 `null` 墓碑！）。

```sql
-- 1. 省略可选字段（避免显式写入 NULL 产生墓碑）
INSERT INTO orders_by_tenant (tenant_id, created_at, order_id, status, total_cents)
VALUES ('ten-east-01', '2026-10-01 01:40:00+0000', 'ORD-0021', 'PAID', 19900);

-- 2. JSON 写入时务必使用 DEFAULT UNSET 避免未传字段生成墓碑
INSERT INTO orders_by_tenant JSON '{
  "tenant_id": "ten-east-01",
  "created_at": "2026-10-01 01:45:00+0000",
  "order_id": "ORD-0022",
  "status": "PENDING"
}' DEFAULT UNSET;
```

---

## 2. 局部更新、集合增量与 `COUNTER` 计数 {#update}

- **非冻结集合无读增量修改**：非冻结的 `SET`、`MAP` 可直接用 `+` / `-` 增量追加或移除元素而无需先读出整行。
- **分布式原子计数器**：高并发指标累加使用独立的 `COUNTER` 表（表中除主键列外所有非主键列必须全为 `counter` 类型），通过 `UPDATE ... SET req_count = req_count + 1` 增量更新。
- **`BATCH` 使用边界**：`LOGGED BATCH` 仅用于维护少量查询表之间的最终原子性双写，**切忌把不同分区的大量写入打包进单个 `BATCH` 当作性能优化手段**（会放大协调节点压力）。

```sql
-- 1. 局部列更新与非冻结集合增量追加
UPDATE orders_by_tenant
SET status = 'SHIPPED', tags = tags + {'express'}
WHERE tenant_id = 'ten-east-01'
  AND created_at = '2026-10-01 01:40:00+0000'
  AND order_id = 'ORD-0021';

-- 2. 专用 COUNTER 表原子累加
UPDATE api_counters
SET req_count = req_count + 1
WHERE service_name = 'checkout-gw' AND day_bucket = '2026-10-01';
```

---

## 3. 默认盲写 Upsert 与 LWT 轻量事务 {#upsert}

- **默认盲写 Upsert（LWW）**：CQL 的 `INSERT` 与 `UPDATE` 底层**完全等价且默认就是盲写 Upsert**——按主键 + 写入时间戳执行 Last-Write-Wins，**写前不读磁盘**，吞吐极高。
- **LWT（Lightweight Transactions）**：当业务要求严格防重“仅在主键不存在时创建”或 CAS 条件乐观锁更新时，使用基于 Paxos / Accord 共识的 **`INSERT INTO ... IF NOT EXISTS`** 或 **`UPDATE ... IF version = 3`**（返回 `[applied]` 布尔列）。
  - **代价提醒**：LWT 需要多轮网络共识往返（传统 Paxos 约 4 轮 RTT），**仅用于关键幂等状态机与唯一性校验，切勿滥用于全量流水写入**。

```sql
-- 1. 仅在主键不存在时创建（返回 [applied] = true / false）
INSERT INTO payment_locks (order_id, worker_id, version)
VALUES ('ORD-0021', 'worker-a', 1)
IF NOT EXISTS;

-- 2. CAS 条件乐观锁更新
UPDATE payment_locks
SET worker_id = 'worker-b', version = 2
WHERE order_id = 'ORD-0021'
IF version = 1;
```

---

## 4. 删除、`TTL` 过期与墓碑控制 {#delete}

- **删除即写墓碑**：CQL 的 `DELETE` 与 `USING TTL` 过期都不会立刻擦除磁盘数据，而是写入墓碑并等待 `gc_grace_seconds` 后经 Compaction 物理回收。
- **避免海量单行/范围删除**：频繁对同一宽分区做大量单行删除极易在读路径触碰 `tombstone_failure_threshold = 100000` 导致查询崩溃；时序/日志类数据应结合 [时间桶建模](./analytics#aggregation) 按整分区删除，或给整张表设置统一的 `default_time_to_live` 配合 TWCS（TimeWindowCompactionStrategy）整文件淘汰。

```sql
-- 1. 写入带 86400 秒自动过期（TTL）的临时记录
INSERT INTO session_tokens (tenant_id, token_id, user_id)
VALUES ('ten-east-01', 'tok_991', 'u_102')
USING TTL 86400;

-- 2. 整分区删除过期时间桶（比逐行删除大幅减少范围墓碑开销）
DELETE FROM device_metrics
WHERE device_id = 'dev-01' AND day_bucket = '2026-09-01';
```

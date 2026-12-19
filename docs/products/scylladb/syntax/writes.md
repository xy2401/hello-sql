# 写入、LWT 与墓碑/TTL 治理

本页整理 ScyllaDB 2025.2 变更类操作（C / U / D）的高频写法，覆盖防墓碑写入、非冻结集合增量更新、LWW 幂等覆盖与 Paxos LWT 条件事务，以及 TTL 墓碑带控制。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，实测结果见 [ScyllaDB 示例数据操作](../sample-data-ops)。

## 1. 防 `NULL` 墓碑写入与 JSON 导入 {#insert}

- **省略未赋值列**：避免显式绑定 `null` 产生 Tombstone；驱动程序使用 Prepared Statement 的 `UNSET` 状态。
- **JSON 写入**：支持 **`INSERT INTO ... JSON '{...}' DEFAULT UNSET`**，保证未出现的字段不生成墓碑。
- **分桶打散热点**：高并发写入表的分区键应包含桶号 `(tenant_id, bucket_id)`，让写入流量均匀分布到集群所有节点的全部 CPU Shard。

```sql
-- 1. 省略缺省列写入
INSERT INTO orders_by_tenant (tenant_id, created_at, order_id, status, total_cents)
VALUES ('ten-sh-01', '2026-10-01 01:40:00+0000', 'ORD-0021', 'PAID', 24500);

-- 2. JSON 写入并配合 DEFAULT UNSET 防墓碑
INSERT INTO orders_by_tenant JSON '{
  "tenant_id": "ten-sh-01",
  "created_at": "2026-10-01 01:45:00+0000",
  "order_id": "ORD-0022",
  "status": "PENDING"
}' DEFAULT UNSET;
```

---

## 2. 非冻结集合增量修改与局部更新 {#update}

- **非冻结集合无读增量更新**：对非冻结的 `SET` / `MAP` 列可直接执行追加或剔除，无需先读出整行再写回：

```sql
-- 局部更新状态并无读向集合追加标签
UPDATE orders_by_tenant
SET status = 'SHIPPED', tags = tags + {'vip'}
WHERE tenant_id = 'ten-sh-01'
  AND created_at = '2026-10-01 01:40:00+0000'
  AND order_id = 'ORD-0021';
```

---

## 3. LWW 幂等覆盖与 LWT（Paxos）轻量事务 {#upsert}

- **默认盲写 Upsert（LWW）**：普通 `INSERT` / `UPDATE` 为天然幂等覆盖（Last-Write-Wins），写前不读盘，延迟极低。
- **强一致防重与条件乐观锁（LWT）**：强一致防重创建使用 **`INSERT INTO ... IF NOT EXISTS`**，条件乐观锁更新使用 **`UPDATE ... IF status = 'PENDING'`**（返回 `[applied]` 布尔列）。ScyllaDB 对同分区 LWT 优化了往返开销，但仍仅建议用于关键状态跃迁，切勿替代常规流水写。

```sql
-- 1. 强一致防重创建
INSERT INTO payment_locks (order_id, worker_id, status)
VALUES ('ORD-0021', 'worker-1', 'PENDING')
IF NOT EXISTS;

-- 2. 条件乐观锁状态跃迁
UPDATE payment_locks
SET status = 'CONFIRMED'
WHERE order_id = 'ORD-0021'
IF status = 'PENDING';
```

---

## 4. 删除与避免 `TTL` 集中过期墓碑带 {#delete}

- **TTL 抖动防连续墓碑带**：大批量数据如果使用完全一致的过期时刻，在到期瞬间会形成大片连续墓碑带（Tombstone Range），导致后续读请求跳过海量过期单元格而尾延迟飙升；建议为 `USING TTL` 叠加小幅随机抖动，或按时间桶建表后整分区删除。

```sql
-- 1. 写入带自动过期 TTL 的记录（批量写入时建议对 TTL 加随机抖动）
INSERT INTO session_tokens (tenant_id, token_id, user_id)
VALUES ('ten-sh-01', 'tok_772', 'u_204')
USING TTL 86400;

-- 2. 按整分区清理过期数据桶
DELETE FROM api_metrics_by_service
WHERE service_name = 'checkout-gw' AND day_bucket = '2026-09-01';
```

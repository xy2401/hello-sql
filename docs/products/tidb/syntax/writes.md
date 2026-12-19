# 新增、更新、Upsert 与删除

本页整理 TiDB 8.5 LTS 在分布式 KV 架构下的变更类语句（C / U / D）守则，重点覆盖防单点写热点主键设计、事务大小分批控制、悲观事务幂等 Upsert 以及原生 `BATCH DELETE`。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 防写热点主键设计与分批新增 {#insert}

- **分布式主键铁律（禁盲用单调 `AUTO_INCREMENT`）**：TiKV 按主键区间切分 Region，单调自增主键会让高并发新写入全部涌向最后一个 Region 造成单点写热点！无严格连续号要求的主键应优先声明 **`BIGINT PRIMARY KEY AUTO_RANDOM`**（打散高位前缀）或复合业务键加 `SHARD_ROW_ID_BITS`。
- **单事务大小控制**：单语句超大批量写入若超过 `tidb_mem_quota_query` 或单事务大小上限（`txn-total-size-limit`），应按每批 **500 ～ 2,000 行**切分事务。

```sql
-- 1. 建表采用 AUTO_RANDOM 消除末尾 Region 写热点
CREATE TABLE orders (
  id BIGINT PRIMARY KEY AUTO_RANDOM,
  customer_id BIGINT NOT NULL,
  status VARCHAR(16) NOT NULL,
  total_cents BIGINT NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_orders_cursor (status, created_at DESC, id DESC)
);

-- 2. 每批 500～2,000 行切分写入
INSERT INTO orders (customer_id, status, total_cents, created_at)
VALUES
  (101, 'PAID', 12900, '2026-10-01 07:00:00'),
  (102, 'PAID',  4500, '2026-10-01 07:00:05');
```

---

## 2. 常规更新与悲观锁控制 {#update}

TiDB 默认启用**悲观事务模式**（行为贴近 MySQL InnoDB 行锁）。热点行更新应尽量缩短事务持锁时间、用单语句原子条件更新代替“先查后改”，并避免单条 `UPDATE` 一次性修改数十万行撑爆单事务内存上限：

```sql
-- 原子条件扣减库存（通过影响行数判断是否扣减成功）
UPDATE inventory
SET stock = stock - 2,
    updated_at = NOW()
WHERE sku = 'A100' AND stock >= 2;
```

---

## 3. 幂等 Upsert（注意与 MySQL 8.4 的语法分叉） {#upsert}

- **语法分叉提醒**：幂等写入使用 `INSERT INTO ... VALUES (...) ON DUPLICATE KEY UPDATE col = VALUES(col)`。注意与 MySQL 8.4 的分叉：**TiDB 8.5 暂未支持 `INSERT ... AS new` 行别名，仍使用 `VALUES(col)`，且不支持 `RETURNING`**。
- **批量防冲突**：批量多行 Upsert 时按唯一键排序并控制在每批 500 ～ 1,000 行内，降低并发悲观锁等待与死锁概率。

```sql
-- TiDB 8.5 幂等 Upsert（使用 VALUES(col)，暂不支持 MySQL 8.4 的 AS new 别名）
INSERT INTO inventory (sku, stock, updated_at)
VALUES
  ('A100', 50, NOW()),
  ('A101', 30, NOW())
ON DUPLICATE KEY UPDATE
  stock = stock + VALUES(stock),
  updated_at = VALUES(updated_at);
```

---

## 4. 安全删除与原生 `BATCH DELETE` {#delete}

大表历史冷数据清理若跑单条百万行 `DELETE`，会轻易触发单事务大小/内存超限并产生大量 MVCC 墓碑键拖慢后续扫描。TiDB 原生提供非事务分批 DML 语法 **`BATCH ON id LIMIT 1000 DELETE FROM ...`**，在服务端自动按主键切分小事务逐批删除：

```sql
-- TiDB 原生非事务分批清理历史数据（自动按 id 切分每批 1,000 行）
BATCH ON id LIMIT 1000
DELETE FROM api_logs
WHERE created_at < '2026-07-01 00:00:00';
```

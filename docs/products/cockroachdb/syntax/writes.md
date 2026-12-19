# 新增、更新、Upsert 与删除

本页整理 CockroachDB 25.2 在分布式强一致（`SERIALIZABLE`）架构下的变更类语句（C / U / D）守则，涵盖防热点主键与哈希分片索引、原生单批次 `UPSERT` vs `ON CONFLICT`、客户端 `40001` 重试铁律以及分批删除。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 防热点主键设计与批量新增 {#insert}

- **分布式主键与二级索引热点规避**：严禁用单调自增序列 `SERIAL` 作为高并发写表主键（所有新写入集中打向最后一个 Range）；优先使用 **`UUID DEFAULT gen_random_uuid()`**，或对有序时间戳索引启用 **Hash-Sharded Index**（`USING HASH`）。
- **批量写入返回生成键**：支持多行 `VALUES` 批量插入并配合 `RETURNING` 一次往返取回生成的 `UUID` 与默认时间戳。

```sql
-- 1. 建表用 UUID 主键 + Hash-Sharded 时间索引打散写热点
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id BIGINT NOT NULL,
  status STRING NOT NULL,
  total_cents BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  INDEX idx_orders_created_hash (created_at DESC) USING HASH
);

-- 2. 批量写入并返回生成的 UUID 主键
INSERT INTO orders (customer_id, status, total_cents)
VALUES
  (101, 'PAID', 12900),
  (102, 'PAID',  4500)
RETURNING id, created_at;
```

---

## 2. 常规更新与 `RETURNING` {#update}

在 `SERIALIZABLE` 隔离级别下，优先使用单语句条件原子更新代替应用层“先查后写”，缩短事务窗口并降低并发冲突重启概率：

```sql
-- 条件原子扣减库存并返回最新余量
UPDATE inventory
SET stock = stock - 2,
    updated_at = now()
WHERE sku = 'A100' AND stock >= 2
RETURNING sku, stock;
```

---

## 3. 原生 `UPSERT` vs `ON CONFLICT` 与 `40001` 重试铁律 {#upsert}

- **两种幂等写入语法**：
  - **`UPSERT INTO tbl (pk, a, b) VALUES (...) RETURNING *`**：CockroachDB 专有快捷语法——当写入提供全部表列且仅按主键盲写覆盖时，引擎无需先读旧行，**只需一次 KV 写批次，吞吐显著高于先读后写**！
  - **`INSERT INTO tbl ... ON CONFLICT (k) DO UPDATE SET cnt = tbl.cnt + EXCLUDED.cnt RETURNING *`**：需要基于旧值做增量计算（如累加库存/配额）或命中二级唯一约束时使用。

::: warning 客户端 `SERIALIZABLE` 事务重试铁律（SQLSTATE `40001`）
CockroachDB 默认运行在最严格的 `SERIALIZABLE` 隔离级别，高并发写冲突会返回 SQLSTATE **`40001`（`restart transaction`）**，业务连接池或应用层必须封装幂等事务重试循环！
:::

```sql
-- 1. 仅按主键全列覆盖：使用专有 UPSERT 省去一次 KV 读批次
UPSERT INTO tenant_quotas (tenant_id, max_qps, updated_at)
VALUES (1001, 5000, now())
RETURNING tenant_id, max_qps;

-- 2. 需要基于旧值增量累加时：使用标准 ON CONFLICT DO UPDATE
INSERT INTO inventory (sku, stock, updated_at)
VALUES ('A100', 50, now())
ON CONFLICT (sku) DO UPDATE
SET stock = inventory.stock + EXCLUDED.stock,
    updated_at = EXCLUDED.updated_at
RETURNING sku, stock;
```

---

## 4. 安全删除与分批清理 {#delete}

大表清理切忌单条语句删除数百万行（会超出事务意图数量上限并引发长时间 Raft 复制滞后）；生产清理优先采用按主键/时间分批 `DELETE ... LIMIT 1000 RETURNING id` 循环，或使用 CockroachDB 原生行级 TTL（`WITH (ttl_expiration_expression = ...)`）后台自动回收过期数据：

```sql
-- 按批删除过期记录（配合循环执行，每次 1,000 行控制单事务规模）
DELETE FROM expired_sessions
WHERE expires_at < now() - INTERVAL '30 days'
LIMIT 1000
RETURNING id;
```

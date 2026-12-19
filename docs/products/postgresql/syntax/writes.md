# 新增、更新、Upsert 与删除

本页整理 PostgreSQL 变更类语句（C / U / D）的常用写法，涵盖批量写入、局部更新、高并发幂等 Upsert、`RETURNING OLD/NEW` 以及安全删除守则。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 {#insert}

PostgreSQL 原生支持多行 `VALUES` 批量插入，并可在单次往返中通过 `RETURNING` 直接取回数据库生成的自增主键、UUID 或默认时间戳：

```sql
-- 批量插入并返回生成的主键与创建时间
INSERT INTO orders (user_id, order_no, total_cents)
VALUES
  (101, 'ORD-2026-0001', 12900),
  (102, 'ORD-2026-0002', 4500)
RETURNING id, order_no, created_at;
```

---

## 2. 常规更新与 JSONB 局部修改 {#update}

- **常规原子更新**：尽量在单条 `UPDATE` 中使用表达式更新（如 `stock = stock - 1` 配合 `WHERE stock >= 1`），避免应用层“先查后写”的竞态丢失。
- **JSONB 局部更新防置空**：修改嵌套字段推荐使用 `jsonb_set_lax(..., 'return_target')`，防止传入 SQL `NULL` 时意外把整列 JSONB 置为 `NULL`。

```sql
-- 1. 条件扣减库存并返回最新余量（无匹配行时说明库存不足）
UPDATE inventory
SET stock = stock - 2,
    updated_at = clock_timestamp()
WHERE sku = 'A100' AND stock >= 2
RETURNING sku, stock;

-- 2. 安全局部更新 JSONB 字段（传 NULL 时保留原文档而不抹空整列）
UPDATE tenant_configs
SET settings = jsonb_set_lax(settings, '{quota}', to_jsonb(:new_quota::int), true, 'return_target'),
    updated_at = now()
WHERE tenant_id = 1001
RETURNING tenant_id, settings;
```

---

## 3. 幂等 Upsert、批量防死锁与 `RETURNING OLD/NEW` {#upsert}

- **推测插入与批量防死锁**：`INSERT ... ON CONFLICT (k) DO UPDATE` 采用推测插入机制，冲突转更新不会留下额外死元组；**批量多行 Upsert 前务必在应用层或子查询中先按冲突键升序排序**，避免并发事务交叉加锁触发死锁。
- **PG 17 / PG 18 返回变更前后行**：PG 17 起 `MERGE` 原生支持 `RETURNING`；**PG 18 起 `INSERT / UPDATE / DELETE / MERGE` 均支持在 `RETURNING` 中直接访问 `OLD.*` 与 `NEW.*`**，无需额外查库即可拿到变更前后快照。

```sql
-- PG 18：并发幂等 Upsert 并同时返回修改前后的库存值
INSERT INTO inventory (sku, stock, updated_at)
VALUES ('A100', 50, clock_timestamp())
ON CONFLICT (sku) DO UPDATE
SET stock = inventory.stock + EXCLUDED.stock,
    updated_at = EXCLUDED.updated_at
RETURNING sku, OLD.stock AS before_stock, NEW.stock AS after_stock;
```

---

## 4. 安全删除与分批清理 {#delete}

- **返回被删行做审计/归档**：使用 `DELETE FROM ... WHERE ... RETURNING *` 可在单次语句中拿到被删数据，或直接包在 CTE 中写入归档表。
- **大表清理防锁表与表膨胀**：避免一次 `DELETE` 数百万行导致长事务钉住 Vacuum 引发严重表膨胀（详见 [MVCC 与 Vacuum](../core-concepts)）；生产大批量清理应按主键分批删除，清空整表优先用 `TRUNCATE TABLE`。

```sql
-- 按主键分批删除过期会话（每次 1,000 行，避免长事务与大面积行锁）
WITH batch AS (
  SELECT id
  FROM expired_sessions
  WHERE expires_at < now() - INTERVAL '30 days'
  ORDER BY id
  LIMIT 1000
  FOR UPDATE SKIP LOCKED
)
DELETE FROM expired_sessions AS s
USING batch
WHERE s.id = batch.id
RETURNING s.id;
```

# 新增、更新、Upsert 与删除

本页整理 MySQL 8.0 / 8.4 LTS（InnoDB）变更类语句（C / U / D）的常用写法，涵盖批量写入、InnoDB 原地 JSON 局部更新、行别名 Upsert 与分批删除守则。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 {#insert}

MySQL 原生支持多行 `VALUES` 批量插入，减少网络往返与事务提交开销。**注意 MySQL 8.4 不支持 `RETURNING` 子句**；如需获取自增主键，应通过客户端协议返回的 `last_insert_id` 或同一连接内调用 `LAST_INSERT_ID()`（多行插入时返回该批首行 ID）。

```sql
-- 批量插入多行订单（单条语句减少事务提交与网络往返）
INSERT INTO orders (user_id, order_no, total_cents)
VALUES
  (101, 'ORD-2026-0001', 12900),
  (102, 'ORD-2026-0002', 4500);
```

---

## 2. 常规更新与 InnoDB 原地 JSON 修改 {#update}

- **条件原子更新**：直接在 `UPDATE ... WHERE` 中完成状态校验与数值增减（如扣减库存），通过受影响行数判断条件是否命中，避免“先查后改”并发覆盖。
- **InnoDB 二进制原地局部更新（Partial Update）**：对同一 JSON 列使用 `JSON_SET` / `JSON_REPLACE` / `JSON_REMOVE` 且新值未超出原存储空间时，InnoDB 会自动走二进制原地局部更新，避免重写整列 redo log。

```sql
-- 1. 原子扣减库存（通过客户端返回的 affected rows = 1 确认扣减成功）
UPDATE inventory
SET stock = stock - 2,
    updated_at = NOW(3)
WHERE sku = 'A100' AND stock >= 2;

-- 2. 原地局部更新 JSON 字段（符合空间条件时 InnoDB 自动走 Partial Update）
UPDATE tenant_configs
SET settings = JSON_SET(settings, '$.quota', 500),
    updated_at = NOW(3)
WHERE tenant_id = 1001;
```

---

## 3. 行别名 Upsert 与受影响行数/自增跳号边界 {#upsert}

- **MySQL 8.4 标准行别名语法**：MySQL 8.0.20+ 弃用了旧版 `VALUES(col)`，应使用行别名 `INSERT INTO ... VALUES (...) AS new ON DUPLICATE KEY UPDATE col = new.col`。
- **不支持 `RETURNING`**：MySQL 8.4 无法在 Upsert 语句末尾直接返回新旧行。

::: warning Upsert 两大边界行为
1. **受影响行数（Affected Rows）为 `2`**：冲突触发更新且列值实际发生变化时，客户端收到的受影响行数为 `2`（值无变化为 `0`，新插入为 `1`），业务层切勿用 `affected_rows == 1` 判定成功。
2. **消耗自增序号**：**每次冲突更新仍会消耗并跳过自增主键 `AUTO_INCREMENT` 序号**，高频冲突场景务必使用 `BIGINT UNSIGNED` 主键防止溢出。
:::

```sql
-- MySQL 8.4 标准行别名 Upsert
INSERT INTO daily_counters (stat_date, metric_key, hit_count)
VALUES ('2026-10-01', 'homepage', 1) AS incoming
ON DUPLICATE KEY UPDATE
  hit_count = daily_counters.hit_count + incoming.hit_count;
```

---

## 4. 安全删除与分批清理 {#delete}

- **大表清理务必分批**：单条 `DELETE` 删除数百万行会产生巨型 Undo Log、长时间持有行锁并阻塞主从复制；生产清理应按主键顺序配合 `LIMIT` 分批提交，清空整表优先使用 `TRUNCATE TABLE`。

```sql
-- 按主键有序分批删除过期会话（每次 1,000 行，循环至 affected_rows = 0）
DELETE FROM expired_sessions
WHERE expires_at < NOW() - INTERVAL 30 DAY
ORDER BY id ASC
LIMIT 1000;
```

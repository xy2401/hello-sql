# 新增、更新、Upsert 与删除

本页整理 MariaDB 10.5 ～ 11.8 LTS 变更类语句（C / U / D）的常用写法，重点突出 MariaDB 原生 `INSERT / REPLACE / DELETE ... RETURNING` 的独特优势与 `UPDATE` 边界。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 `RETURNING` {#insert}

MariaDB 的 **`INSERT ... RETURNING`**、`REPLACE ... RETURNING` 与 `DELETE ... RETURNING` 原生可用（弥补了 MySQL 8.4 无 `RETURNING` 的短板），批量插入后可在单次往返中直接取回生成的自增主键与默认值：

```sql
-- 批量插入并直接返回生成的主键与创建时间
INSERT INTO orders (user_id, order_no, total_cents)
VALUES
  (101, 'ORD-2026-0001', 12900),
  (102, 'ORD-2026-0002', 4500)
RETURNING id, order_no, created_at;
```

---

## 2. 常规更新与 JSON 修改边界 {#update}

- **单表 `UPDATE` 暂不支持 `RETURNING`**：MariaDB 目前仅对 `INSERT`、`REPLACE` 与 `DELETE` 提供 `RETURNING` 子句；条件原子更新仍通过受影响行数判断条件是否命中。
- **JSON 文本更新**：使用 `JSON_SET` / `JSON_REPLACE` / `JSON_REMOVE` 修改字段；由于 MariaDB 中 `JSON` 底层为 `LONGTEXT` 文本别名，更新时会按文本列重写，不具备 MySQL 8 的二进制原地局部更新机制。

```sql
-- 1. 原子扣减库存
UPDATE inventory
SET stock = stock - 2,
    updated_at = NOW(3)
WHERE sku = 'A100' AND stock >= 2;

-- 2. 修改 JSON 字段
UPDATE tenant_configs
SET settings = JSON_SET(settings, '$.quota', 500)
WHERE tenant_id = 1001;
```

---

## 3. 幂等 Upsert 与原生 `RETURNING` {#upsert}

- **Upsert 直接返回最新行**：MariaDB Upsert 使用 `INSERT INTO ... ON DUPLICATE KEY UPDATE col = VALUES(col)`，可直接在末尾接 **`RETURNING *`** 原子拿回写入或更新后的完整行，省去额外 `SELECT`。

```sql
-- MariaDB 专属优势：幂等 Upsert 直接附带 RETURNING 拿回最新计数与主键
INSERT INTO api_quotas (app_id, used_calls)
VALUES ('app_901', 1)
ON DUPLICATE KEY UPDATE used_calls = used_calls + 1
RETURNING app_id, used_calls;
```

---

## 4. 安全删除与 `DELETE ... RETURNING` {#delete}

- **返回被删行做审计/日志**：使用 `DELETE FROM ... WHERE ... RETURNING` 可在删除的同时取回被清理的主键或快照。
- **大表分批清理**：生产清理大量历史数据时按主键顺序配合 `LIMIT` 分批提交，避免长事务与大面积行锁；清空整表优先使用 `TRUNCATE TABLE`。

```sql
-- 按主键分批删除过期会话并返回本次清理的 ID 列表
DELETE FROM expired_sessions
WHERE expires_at < NOW() - INTERVAL 30 DAY
ORDER BY id ASC
LIMIT 1000
RETURNING id;
```

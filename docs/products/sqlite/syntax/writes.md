# 新增、更新、Upsert 与删除

本页整理 SQLite 3.35+ 变更类语句（C / U / D）的常用写法，涵盖 `RETURNING`、`JSONB` 局部更新、**禁用 `INSERT OR REPLACE`** 写入红线以及安全分批删除。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 `RETURNING` {#insert}

SQLite 3.35.0+ 起对 `INSERT`、`UPDATE`、`DELETE` 均原生支持 `RETURNING` 子句，多行批量插入可在单次语句中直接拿回自增主键与默认时间戳：

```sql
-- 批量插入并返回生成的主键与时间戳
INSERT INTO notes (folder_id, title, updated_at)
VALUES
  (7, 'SQLite WAL 笔记', unixepoch()),
  (7, 'FTS5 trigram 测试', unixepoch())
RETURNING id, title, updated_at;
```

---

## 2. 常规更新与 `JSONB` 局部修改 {#update}

- **条件原子更新 + `RETURNING`**：在 `WHERE` 中直接校验条件并返回最新值，避免“先查后写”竞态。
- **`JSONB` 原地函数修改**：对 3.45+ `BLOB` 存储的 `JSONB` 列，使用 `jsonb_set` / `jsonb_replace` / `jsonb_remove` 直接返回二进制 `JSONB`，避免反复文本解析与序列化。

```sql
-- 1. 条件扣减库存并返回最新余量
UPDATE inventory
SET stock = stock - 2,
    updated_at = unixepoch()
WHERE sku = 'A100' AND stock >= 2
RETURNING sku, stock;

-- 2. 修改 JSONB 列中的单个字段
UPDATE kv_cache
SET payload = jsonb_set(payload, '$.role', 'maintainer'),
    updated_at = unixepoch()
WHERE cache_key = 'user:42'
RETURNING cache_key, json(payload) AS payload_json;
```

---

## 3. UPSERT 与重复请求 {#upsert}

::: warning 头号写入红线：严禁将 `INSERT OR REPLACE` 当作 Upsert
`INSERT OR REPLACE` 在遇到唯一冲突时的语义是**先整行 `DELETE` 再重新 `INSERT`**：这不仅会把未在语句中列出的列重置为默认值、改变隐式 `rowid`，在开启 `PRAGMA foreign_keys = ON` 时**还会直接触发子表的 `ON DELETE CASCADE` 级联删除**！
:::

冲突时是覆盖还是累加，取决于业务目标。假设空的 `kv_cache` 表以 `cache_key` 为主键。下面用 SQLite 3.45+ 的 JSONB 保存值，每次访问都要计数。

```sql
-- 计数器。相同请求重复到达时也会累加。
INSERT INTO kv_cache (cache_key, payload, hit_count, updated_at)
VALUES ('user:42', jsonb('{"role":"admin"}'), 1, unixepoch())
ON CONFLICT(cache_key) DO UPDATE
SET payload = excluded.payload,
    hit_count = kv_cache.hit_count + 1,
    updated_at = excluded.updated_at
RETURNING cache_key, json(payload) AS payload_json, hit_count;
```

**重复执行两次**，第一次返回 1，第二次返回 2。操作可以原子地完成，但重试会多记一次。若只同步权限快照，可以在临时表中比较这段写法。

```sql
CREATE TEMP TABLE IF NOT EXISTS role_snapshot (
  user_id INTEGER PRIMARY KEY,
  role TEXT NOT NULL
);
INSERT INTO role_snapshot (user_id, role) VALUES (42, 'admin')
ON CONFLICT(user_id) DO UPDATE SET role = excluded.role
WHERE role_snapshot.role IS NOT excluded.role;
SELECT changes() AS changed_rows;
```

首次运行返回 1，再运行返回 0，表里一直只有同一条角色记录。若需要“每笔请求恰好计数一次”，为请求分配唯一 ID，在同一个事务中记录 ID，仅在首次插入成功时累加。只按用户 ID 去重会吞掉同一用户的下一次合法访问。

---

## 4. 安全删除与分批清理 {#delete}

- **单写者锁与分批删除**：SQLite 采用单写者并发模型，长时间持有写事务会阻塞其他写入（WAL 模式下仍阻塞并发写）；默认编译选项不支持 `DELETE ... LIMIT`，分批清理标准写法是通过子查询按 `id` / `rowid` 截断并配合 `RETURNING` 跟踪清理进度：

```sql
-- 按主键分批删除过期记录（兼容默认编译的 SQLite，无需启用 UPDATE_DELETE_LIMIT）
DELETE FROM expired_sessions
WHERE id IN (
  SELECT id
  FROM expired_sessions
  WHERE expires_at < unixepoch() - 86400 * 30
  ORDER BY id
  LIMIT 1000
)
RETURNING id;
```

# UPSERT、幂等性与返回行

UPSERT 规定遇到冲突时如何写入。重复写入同一份快照可以保持最终状态，重复执行计数累加会改变状态。先用 [SQLite 重试实验](/products/sqlite/syntax/writes#upsert) 区分这两种情况，再比较各引擎如何处理并发与返回行。

## 1. UPSERT 五大流派与并发防线

### 流派一：`INSERT ... ON CONFLICT DO UPDATE`
- **适用引擎**：[PostgreSQL / TimescaleDB](/products/postgresql/syntax/writes#upsert)、[SQLite](/products/sqlite/syntax/writes#upsert)、[DuckDB](/products/duckdb/syntax/writes#upsert)。
- **并发与边界要点**：PostgreSQL 推测插入失败不产生死元组，但**批量 Upsert 前务必先按冲突键排序**，避免多事务交叉锁行引发死锁；SQLite **严禁把 `INSERT OR REPLACE` 当作 Upsert 使用**——它会先 `DELETE` 旧行再重插，不仅改变隐式 `rowid`，还会误触发 `ON DELETE CASCADE` 外键级联删除。

### 流派二：`INSERT ... ON DUPLICATE KEY UPDATE`
- **适用引擎**：[MySQL 8.4 / MariaDB](/products/mysql/syntax/writes#upsert)。
- **边界要点**：MySQL 8.4 推荐使用行别名 `INSERT INTO t VALUES (...) AS new ON DUPLICATE KEY UPDATE c = new.c`（旧 `VALUES(c)` 已弃用）；**冲突触发更新时受影响行数返回 `2`，且仍会消耗并跳过自增 ID**，导致自增主键出现空洞。

### 流派三：标准 `MERGE INTO`
- **适用引擎**：[SQL Server](/products/mssqlserver/syntax/writes#upsert)、[Oracle](/products/oracle/syntax/writes#upsert)、[DuckDB](/products/duckdb/syntax/writes#upsert)、PostgreSQL（15+）。
- **并发与边界要点**：
  - **SQL Server 高并发红线**：单键或批量 `MERGE` 必须加 **`WITH (HOLDLOCK)`**（或 `SERIALIZABLE`），否则 `WHEN NOT MATCHED` 在并发竞态下仍会双插报主键冲突。
  - **Oracle 限制**：禁止在 `UPDATE` 子句中修改 `ON` 连接列；源表 `src` 若出现重复关联键直接报 `ORA-30926`。

### 流派四：异步合并去重（OLAP）
- **适用引擎**：[ClickHouse](/products/clickhouse/syntax/writes#upsert)。
- **实现方式**：非事务型行级 Upsert，采用 `ReplacingMergeTree(ver, is_deleted)` 按 `ORDER BY` 排序键在后台异步合并去重；强一致去重读加 `SELECT ... FROM t FINAL` 或用 `argMax(col, ver)` 聚合。**`ORDER BY` 主键列绝对不可变**，若业务属性变更写了新排序键，旧行将永远不会被去重合并。

### 流派五：文档与搜索 Upsert
- **MongoDB**：`updateOne(filter, update, { upsert: true })` 必须配**唯一索引**兜底；若 `filter` 含范围或非唯一条件，并发下仍可能抛 **`E11000` 重复键异常**，客户端应捕获后幂等重试 1 次（可选唯一键用 Partial Unique Index）。
- **Elasticsearch / OpenSearch**：`POST /idx/_update/<id>` 配 `"doc_as_upsert": true` 或 `"scripted_upsert": true`；并发防覆盖必须携带乐观锁 `?if_seq_no=X&if_primary_term=Y`。注意 **`doc` 与 `script` 同时传入时 `doc` 会被静默忽略**，且 `doc_as_upsert` 不会触发 Ingest Pipeline。

---

## 2. 原子返回写入行与 JSON 局部更新

- **返回变更前后对照**：
  - **PostgreSQL 18 / Oracle 23ai+**：支持 `RETURNING OLD.*, NEW.*`（PostgreSQL 17+ 的 `MERGE` 与 Oracle 23ai+ 的 `MERGE` 均已支持 `RETURNING`）。
  - **SQL Server**：`OUTPUT $action, INSERTED.*, DELETED.*`。
  - **DuckDB**：`MERGE INTO ... RETURNING merge_action, *` 可直接区分每行实际执行的 `'INSERT'` / `'UPDATE'` / `'DELETE'`。
  - **SQLite / MariaDB**：SQLite 3.35+ 原生支持 `RETURNING *`；MariaDB 支持 `INSERT / REPLACE / DELETE ... RETURNING`；**MySQL 8.4 仍不支持 `RETURNING`**。
  - **MongoDB**：`findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' })`。
- **JSON 局部更新要点**：
  - PostgreSQL 优先用 `jsonb_set_lax(..., 'return_target')`，防止传入 SQL `NULL` 意外把整列置空；
  - MySQL `JSON_SET` 在同列满足空间条件时可自动执行二进制原地局部更新；
  - SQL Server 2025 原生 `json` 类型新增 `.modify()` 原地更新（旧版 `nvarchar` 用 `JSON_MODIFY`）；Oracle 推荐声明式 `JSON_TRANSFORM`；MongoDB 用 `$set` / `$setOnInsert` / `$inc` / `$push` / `$addToSet`。

::: code-group
```sql [PostgreSQL 18 (RETURNING OLD/NEW + jsonb_set_lax)]
INSERT INTO tenant_configs (tenant_id, settings, updated_at)
VALUES (1001, '{"theme":"dark","quota":50}'::jsonb, now())
ON CONFLICT (tenant_id) DO UPDATE
SET settings = jsonb_set_lax(
      tenant_configs.settings, '{quota}',
      to_jsonb(EXCLUDED.settings->'quota'), true, 'return_target'
    ),
    updated_at = EXCLUDED.updated_at
RETURNING OLD.settings AS prev_settings, NEW.settings AS curr_settings;
```

```sql [SQLite (ON CONFLICT 替代 INSERT OR REPLACE)]
INSERT INTO user_quotas (user_id, used_bytes)
VALUES (42, 1024)
ON CONFLICT(user_id) DO UPDATE
SET used_bytes = user_quotas.used_bytes + excluded.used_bytes
RETURNING user_id, used_bytes;
```

```sql [SQL Server (MERGE WITH HOLDLOCK + OUTPUT)]
MERGE INTO user_quotas WITH (HOLDLOCK) AS tgt
USING (VALUES (42, 1024)) AS src(user_id, delta)
  ON tgt.user_id = src.user_id
WHEN MATCHED THEN
  UPDATE SET used_bytes = tgt.used_bytes + src.delta
WHEN NOT MATCHED THEN
  INSERT (user_id, used_bytes) VALUES (src.user_id, src.delta)
OUTPUT $action, INSERTED.user_id, INSERTED.used_bytes;
```

```javascript [MongoDB (findOneAndUpdate + $setOnInsert)]
db.userQuotas.findOneAndUpdate(
  { userId: 42 },
  {
    $inc: { usedBytes: 1024 },
    $setOnInsert: { createdAt: new Date() }
  },
  { upsert: true, returnDocument: 'after' }
);
```
:::

## 各库专章

<div class="db-chapter-links">
  <a href="/products/postgresql/syntax/writes#upsert"><DatabaseLogo id="postgresql" :size="20" /><span>PostgreSQL</span></a>
  <a href="/products/mysql/syntax/writes#upsert"><DatabaseLogo id="mysql" :size="20" /><span>MySQL</span></a>
  <a href="/products/mariadb/syntax/writes#upsert"><DatabaseLogo id="mariadb" :size="20" /><span>MariaDB</span></a>
  <a href="/products/sqlite/syntax/writes#upsert"><DatabaseLogo id="sqlite" :size="20" /><span>SQLite</span></a>
  <a href="/products/duckdb/syntax/writes#upsert"><DatabaseLogo id="duckdb" :size="20" /><span>DuckDB</span></a>
  <a href="/products/mssqlserver/syntax/writes#upsert"><DatabaseLogo id="sql-server" :size="20" /><span>SQL Server</span></a>
  <a href="/products/oracle/syntax/writes#upsert"><DatabaseLogo id="oracle" :size="20" /><span>Oracle</span></a>
  <a href="/products/clickhouse/syntax/writes#upsert"><DatabaseLogo id="clickhouse" :size="20" /><span>ClickHouse</span></a>
  <a href="/products/mongodb/syntax/writes#upsert"><DatabaseLogo id="mongodb" :size="20" /><span>MongoDB 写入与 Upsert</span></a>
  <a href="/products/elasticsearch/syntax/writes#upsert"><DatabaseLogo id="elasticsearch" :size="20" /><span>Elasticsearch</span></a>
</div>

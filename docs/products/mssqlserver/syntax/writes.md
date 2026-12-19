# 新增、更新、Upsert 与删除

本页整理 SQL Server（T-SQL）变更类语句（C / U / D）的常用写法，涵盖 `OUTPUT` 返回新旧行、SQL Server 2025 原生 `json.modify`、高并发安全 `MERGE WITH (HOLDLOCK)` 以及防锁升级分批删除。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 `OUTPUT` {#insert}

T-SQL 使用 `OUTPUT INSERTED.*` 在单条批量 `INSERT` 中直接返回数据库生成的 `IDENTITY` 主键、`NEWSEQUENTIALID()` 或默认时间戳：

```sql
-- 批量插入并返回生成的主键与创建时间
INSERT INTO dbo.Orders (UserId, OrderNo, TotalAmount)
OUTPUT INSERTED.OrderId, INSERTED.OrderNo, INSERTED.CreatedAt
VALUES
  (101, N'ORD-2026-0001', 129.00),
  (102, N'ORD-2026-0002', 45.00);
```

---

## 2. 常规更新与 JSON 局部修改 {#update}

- **条件原子更新 + `OUTPUT`**：在 `UPDATE` 中同时通过 `DELETED.*` 与 `INSERTED.*` 取回变更前后的列值。
- **JSON 局部更新**：SQL Server ≤2022 对 `nvarchar` JSON 列使用 `JSON_MODIFY(col, '$.quota', 100)`；**SQL Server 2025（17.x）** 对原生二进制 `json` 列提供原地局部修改方法 **`col.modify('$.quota', 100)`**。

```sql
-- 1. 原子扣减库存并同时返回扣减前后余量
UPDATE dbo.Inventory
SET Stock = Stock - 2,
    UpdatedAt = SYSUTCDATETIME()
OUTPUT INSERTED.Sku, DELETED.Stock AS BeforeStock, INSERTED.Stock AS AfterStock
WHERE Sku = N'A100' AND Stock >= 2;

-- 2. SQL Server 2025：原生二进制 json 列原地局部修改
UPDATE dbo.TenantConfigs
SET Settings.modify('$.quota', 500)
WHERE TenantId = 1001;
```

---

## 3. 高并发安全 `MERGE` 必加 `WITH (HOLDLOCK)` 与 `OUTPUT` {#upsert}

::: warning 裸写 `MERGE` 的高并发竞态红线
裸写 `MERGE INTO dbo.T` 在默认 `READ COMMITTED` 隔离级别下存在经典竞态漏洞：两个并发会话同时判定 `NOT MATCHED` 后双双执行 `INSERT`，引发主键冲突报错！**单键或小批次并发 Upsert 必须在目标表后显式加锁提示 `WITH (HOLDLOCK)`（或 `UPDLOCK, SERIALIZABLE`）**。
:::

- **返回执行动作与变更前后行**：利用 `OUTPUT $action, INSERTED.*, DELETED.*` 原子返回本次实际执行了 `'INSERT'` 还是 `'UPDATE'` 及变更前后值。

```sql
-- 高并发安全的幂等 Upsert + OUTPUT 返回动作与最新行
MERGE INTO dbo.DailyMetrics WITH (HOLDLOCK) AS tgt
USING (VALUES (CAST('2026-10-01' AS date), N'checkout', 1)) AS src (MetricDate, ServiceName, DeltaCount)
ON tgt.MetricDate = src.MetricDate AND tgt.ServiceName = src.ServiceName
WHEN MATCHED THEN
  UPDATE SET
    RequestCount = tgt.RequestCount + src.DeltaCount,
    UpdatedAt = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
  INSERT (MetricDate, ServiceName, RequestCount, UpdatedAt)
  VALUES (src.MetricDate, src.ServiceName, src.DeltaCount, SYSUTCDATETIME())
OUTPUT $action AS MergeAction, INSERTED.MetricDate, INSERTED.ServiceName, INSERTED.RequestCount;
```

---

## 4. 安全删除与防锁升级分批清理 {#delete}

- **防止锁升级（Lock Escalation）与日志暴涨**：SQL Server 单条语句在单表持有超过约 5,000 个行锁时会触发锁升级为整表锁；大表清理应使用 `DELETE TOP (1000)` 分批提交（控制每批 < 4,000 行），清空整表优先使用 `TRUNCATE TABLE`。

```sql
-- 按批删除过期会话并返回被删主键（循环执行直至 @@ROWCOUNT = 0）
DELETE TOP (1000)
FROM dbo.ExpiredSessions
OUTPUT DELETED.SessionId
WHERE ExpiresAt < DATEADD(DAY, -30, SYSUTCDATETIME());
```

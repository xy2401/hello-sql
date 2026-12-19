# 新增、更新、Upsert 与删除

本页整理 Oracle Database（19c / 21c / 23ai / 26ai）变更类语句（C / U / D）的常用写法，涵盖 23ai 多行 `VALUES`、`JSON_TRANSFORM` 局部更新、`MERGE` 两大铁律与 23ai `RETURNING OLD/NEW` 以及安全分批删除。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 {#insert}

- **多行插入演进**：**Oracle 23ai+** 起支持 SQL 标准 Table Value Constructor 多行 `INSERT INTO ... VALUES (...), (...)`（在 19c / 21c 中需写 `INSERT ALL INTO ... VALUES (...) INTO ... VALUES (...) SELECT 1 FROM dual` 或驱动层数组绑定 `forall` / batch bind）。
- 单行写入可通过 `RETURNING id, created_at INTO :out_id, :out_ts` 直接取回序列/Identity 主键。

```sql
-- Oracle 23ai+ 标准多行 VALUES 批量插入
INSERT INTO orders (user_id, order_no, total_cents)
VALUES
  (101, 'ORD-2026-0001', 12900),
  (102, 'ORD-2026-0002', 4500);
```

---

## 2. 常规更新与 `JSON_TRANSFORM` 局部修改 {#update}

- **条件原子更新与 23ai `RETURNING OLD/NEW`**：**Oracle 23ai+** 起，`UPDATE` 与 `MERGE` 原生支持在 `RETURNING` 中同时引用变更前后的 **`OLD.col` 与 `NEW.col`**。
- **JSON 声明式局部更新**：修改原生 `JSON`（OSON）列推荐使用声明式 **`JSON_TRANSFORM(doc, SET '$.quota' = 200, APPEND '$.tags' = 'vip')`**，可在一个表达式中原子完成多路径增删改。

```sql
-- 1. 原子扣减库存
UPDATE inventory
SET stock = stock - 2,
    updated_at = SYSTIMESTAMP
WHERE sku = 'SKU-100' AND stock >= 2;

-- 2. 使用 JSON_TRANSFORM 原子局部更新多个字段
UPDATE tenant_configs
SET doc = JSON_TRANSFORM(
      doc,
      SET '$.quota' = 200,
      APPEND '$.tags' = 'vip'
    ),
    updated_at = SYSTIMESTAMP
WHERE tenant_id = 1001;
```

---

## 3. `MERGE` 两大铁律与 23ai+ `RETURNING OLD/NEW` {#upsert}

::: warning `MERGE` 两大铁律
1. **禁止修改 `ON` 关联列（`ORA-38104`）**：`WHEN MATCHED THEN UPDATE SET` 中**严禁修改 `ON (...)` 子句引用过的关联列**，否则直接报 `ORA-38104`。
2. **源数据集必须唯一（`ORA-30926`）**：`USING` 源数据集对于同一目标行若出现多条匹配记录，会直接抛 **`ORA-30926: unable to get a stable set of rows`**（源表入 `MERGE` 前必须先聚合或去重！）。
:::

- **23ai+ `MERGE RETURNING`**：Oracle 23ai+ 起 `MERGE` 原生支持 `RETURNING OLD.col, NEW.col INTO ...` 原子拿回变更前后值。

```sql
-- 安全去重后的 MERGE 幂等 Upsert
MERGE INTO inventory tgt
USING (SELECT 'SKU-100' AS sku, 20 AS add_qty FROM dual) src
ON (tgt.sku = src.sku)
WHEN MATCHED THEN
  UPDATE SET tgt.stock = tgt.stock + src.add_qty, tgt.updated_at = SYSTIMESTAMP
WHEN NOT MATCHED THEN
  INSERT (sku, stock, updated_at) VALUES (src.sku, src.add_qty, SYSTIMESTAMP);
```

---

## 4. 安全删除与分批清理 {#delete}

- **控制 Undo 表空间消耗**：单条 `DELETE` 清理数百万行会迅速撑满 Undo 表空间并引发长时间行锁；生产批量清理应配合 `ROWNUM <= 1000` 循环分批提交，清空整表或历史分区优先使用 `TRUNCATE TABLE` / `ALTER TABLE ... DROP PARTITION`。

```sql
-- 分批删除过期会话（每次 1,000 行，循环提交直至 SQL%ROWCOUNT = 0）
DELETE FROM expired_sessions
WHERE expires_at < SYSTIMESTAMP - INTERVAL '30' DAY
  AND ROWNUM <= 1000;
```

# 新增、更新、Upsert 与删除

本页整理 DuckDB 变更类语句（C / U / D）的常用写法，涵盖批量写入、关联更新、幂等 `ON CONFLICT` / `MERGE ... RETURNING merge_action` 以及安全删除守则。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)。

## 1. 新增与批量写入 {#insert}

DuckDB 面向列式压缩存储，应尽量避免高频单行 `INSERT`（会制造大量极小 Row Group 并拖慢扫描），推荐多行 `VALUES`、`INSERT INTO ... BY NAME` 或直接从 Parquet / CSV / DuckDB 查询结果批量灌入，并可配合 `RETURNING` 取回写入行：

```sql
-- 1. 批量插入并按列名对齐（BY NAME 避免列序错位）
INSERT INTO dim_products BY NAME
SELECT sku, title, price, current_timestamp AS updated_at
FROM read_parquet('staging/products_*.parquet');

-- 2. 多行 VALUES 写入并返回写入明细
INSERT INTO dim_products (sku, title, price, updated_at)
VALUES
  ('A100', '机械键盘', 399.00, current_timestamp),
  ('A101', '静电容轴', 129.00, current_timestamp)
RETURNING sku, title, updated_at;
```

---

## 2. 常规更新与 `UPDATE ... FROM` {#update}

DuckDB 支持标准单表 `UPDATE` 及 PostgreSQL 风格的 `UPDATE ... FROM` 关联更新，并支持通过 `RETURNING` 直接核对变更结果：

```sql
-- 从临时调价表批量更新商品价格并返回更新后的记录
UPDATE dim_products AS tgt
SET price = src.new_price,
    updated_at = current_timestamp
FROM price_adjustments AS src
WHERE tgt.sku = src.sku
  AND tgt.price IS DISTINCT FROM src.new_price
RETURNING tgt.sku, tgt.price, tgt.updated_at;
```

---

## 3. 幂等 Upsert 与 `MERGE ... RETURNING merge_action` {#upsert}

- **带主键/唯一约束表的 `ON CONFLICT`**：支持 `INSERT ... ON CONFLICT (k) DO UPDATE ... RETURNING *`（或 `DO NOTHING` 静默跳过冲突行）。
- **无主键大宽表的标准 `MERGE INTO`**：即使目标表未建唯一约束，仍可通过 `MERGE INTO` 按任意业务键同步变更；**DuckDB 1.4+ 原生支持 `RETURNING merge_action, *`**，在单条语句中直接返回每行实际触发的是 `'INSERT'`、`'UPDATE'` 还是 `'DELETE'`！

```sql
-- 1. 有唯一索引时的幂等 Upsert
INSERT INTO inventory (sku, stock, updated_at)
VALUES ('A100', 50, current_timestamp)
ON CONFLICT (sku) DO UPDATE
SET stock = inventory.stock + EXCLUDED.stock,
    updated_at = EXCLUDED.updated_at
RETURNING sku, stock;

-- 2. MERGE INTO 配合 RETURNING merge_action 审计本批同步的新增与更新明细
MERGE INTO dim_products AS tgt
USING staging_products AS src
ON tgt.sku = src.sku
WHEN MATCHED THEN
  UPDATE SET price = src.price, updated_at = current_timestamp
WHEN NOT MATCHED THEN
  INSERT (sku, title, price, updated_at) VALUES (src.sku, src.title, src.price, current_timestamp)
RETURNING merge_action, tgt.sku, tgt.price;
```

---

## 4. 安全删除与重建整理 {#delete}

- **关联删除与返回被删行**：支持 `DELETE FROM tbl USING other WHERE ... RETURNING *`，便于直接审计或归档被删记录。
- **列存大范围清理建议**：DuckDB 采用列存删除向量（Deletion Vector）标记删除，大比例清理（如删除整张表 >50% 的历史数据）或频繁零散删改后，建议优先 `TRUNCATE TABLE`、`CREATE OR REPLACE TABLE` 重建，或执行 `CHECKPOINT` 触发落盘与空间整理。

```sql
-- 使用 USING 关联删除过期记录并返回主键
DELETE FROM telemetry AS t
USING expired_sessions AS s
WHERE t.session_id = s.session_id
  AND t.event_time < TIMESTAMPTZ '2026-01-01 00:00:00Z'
RETURNING t.session_id;
```

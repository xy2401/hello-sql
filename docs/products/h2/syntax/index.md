# H2 查询、写入与计划

## 同一订单被推送两次 {#example}

门店每次上传订单的当前金额。重复推送同一份快照不应产生第二张订单。按 [连接与执行](../cli) 打开新的 H2 内存会话，再依次运行以下示例。[手册实测](/products/h2/#capture)记录了 H2 2.3.232 嵌入式内存库的实际输出。

```sql
CREATE TABLE receipt (
  receipt_id INTEGER PRIMARY KEY,
  shop_id INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0)
);
INSERT INTO receipt VALUES
  (101, 1, 1200), (102, 1, 2400), (103, 2, 800);
MERGE INTO receipt (receipt_id, shop_id, amount_cents)
KEY (receipt_id) VALUES (102, 1, 2600);
MERGE INTO receipt (receipt_id, shop_id, amount_cents)
KEY (receipt_id) VALUES (102, 1, 2600);
SELECT receipt_id, amount_cents
FROM receipt WHERE shop_id = 1
ORDER BY amount_cents DESC, receipt_id;
```

预期先看到 102 号订单的 2,600 分，再看到 101 号的 1,200 分。H2 的简写 `MERGE INTO … KEY` 按指定列寻找旧行，主键保证只会匹配一条。若输入是金额增量，需要另设事件唯一键和去重机制。

## 按店核对

```sql
SELECT shop_id, COUNT(*) AS receipts,
       SUM(amount_cents) AS total_cents
FROM receipt
GROUP BY shop_id
ORDER BY shop_id;
```

| shop_id | receipts | total_cents |
| ---: | ---: | ---: |
| 1 | 2 | 3800 |
| 2 | 1 | 800 |

思考一个边界。若订单号仅在门店内部唯一，当前主键会让两家店的同号订单互相覆盖。此时主键和 MERGE 匹配列都应包含 `shop_id`。

## 查看数据访问路径

```sql
CREATE INDEX receipt_by_shop ON receipt(shop_id, amount_cents DESC, receipt_id);
EXPLAIN ANALYZE
SELECT receipt_id, amount_cents
FROM receipt
WHERE shop_id = 1
ORDER BY amount_cents DESC, receipt_id;
```

索引第一列服务等值筛选，其余两列匹配排序。检查计划中的扫描量和索引名称。只有三行时不能据此估算线上收益。`EXPLAIN ANALYZE` 会真实执行所分析的语句，这里只分析查询。

参阅 [H2 官方 MERGE 与 EXPLAIN 命令](https://www.h2database.com/html/commands.html) 和 [多库写入语法对照](/matrix/sql-dialects/upsert)。

# OceanBase 库存事务与跨仓汇总

## 在同一会话预留库存 {#example}

假定有两个仓库，订单要求从一号仓预留商品 101 共 6 件。以下示例面向社区版 MySQL 模式。库存扣减与回滚后的汇总可对照[手册实测](/products/oceanbase/#capture)。使用有权限的独立空练习库，先建表并提交初始数据，再单独演示扣减。

```sql
CREATE TABLE lesson_inventory (
  warehouse_id INT NOT NULL,
  product_id BIGINT NOT NULL,
  stock INT NOT NULL,
  PRIMARY KEY (warehouse_id, product_id)
);

START TRANSACTION;
INSERT INTO lesson_inventory VALUES
  (1, 101, 8), (1, 102, 2), (2, 101, 12);
COMMIT;
```

将库存条件与扣减放在同一条 [UPDATE](https://docs.oceanbase.com/oceanbase-database/V4.3.5-update-data-mysql-compatible-mode) 中。在同一会话完整执行以下事务，避免留下长时间运行的未提交写入。

```sql
START TRANSACTION;
UPDATE lesson_inventory
SET stock = stock - 6
WHERE warehouse_id = 1 AND product_id = 101
  AND stock >= 6;

SELECT warehouse_id, product_id, stock
FROM lesson_inventory
WHERE warehouse_id = 1 AND product_id = 101;
ROLLBACK;
```

第一条更新预期影响一行，会话内查询读到 2。回滚后再查应恢复为 8。把更新条件和读取条件中的商品号同时改成 102，预期更新零行，库存仍为 2。如果需求允许扣到零，应专门增加库存恰好为 6 的边界测试。

## 统计各商品的可用量

```sql
SELECT product_id, SUM(stock) AS total_stock
FROM lesson_inventory
GROUP BY product_id
ORDER BY product_id;
```

回滚完成后，商品 101 的两仓合计为 20，商品 102 为 2。若把事务尾部改成提交，商品 101 的合计将变成 14。记录扣减事件时还需防止同一业务请求重试产生二次扣减，可用请求唯一键并把流水和修改放在一个事务里。

## 比较访问路径

分别给点查和跨仓汇总加上 [官方 EXPLAIN](https://docs.oceanbase.com/oceanbase-database/V4.3.5-explain-mysql-compatible-mode) 前缀。点查可以利用主键的全部字段。跨仓按商品汇总时缺少主键首列，关注扫描行数与聚合位置。在按仓库分区的大表中，还要核对实际访问的分区数量。本例没有声明分区，无法据此推断跨节点成本。

资料核对日期：2026-12-19。

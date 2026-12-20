# StarRocks 主键表与库存同步

## 两批写入维护当前库存 {#example}

某连锁店每次上报的是新的库存余额。一号仓的商品 101 从 9 件变为 5 件，应当用 5 替换 9。下面的示例按 [官方主键表文档](https://docs.starrocks.io/docs/table_design/table_types/primary_key_table/) 整理。同一主键写入前后的库存变化可对照[手册实测](/products/starrocks/#capture)。

在空练习库中建一张单副本表。复合主键确保不同仓库的同款商品互不覆盖。这里采用存算一体环境，单桶设置仅用于小样本。

```sql
CREATE TABLE lesson_stock (
  warehouse_id INT NOT NULL,
  product_id BIGINT NOT NULL,
  on_hand INT NOT NULL,
  snapshot_at DATETIME NOT NULL
)
ENGINE=OLAP
PRIMARY KEY (warehouse_id, product_id)
DISTRIBUTED BY HASH(warehouse_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO lesson_stock VALUES
  (1, 101, 9, '2026-03-01 09:00:00'),
  (1, 102, 6, '2026-03-01 09:00:00'),
  (2, 101, 8, '2026-03-01 09:00:00');

INSERT INTO lesson_stock VALUES
  (1, 101, 5, '2026-03-01 11:00:00');
```

## 对照明细和汇总

```sql
SELECT warehouse_id, product_id, on_hand
FROM lesson_stock
WHERE product_id = 101
ORDER BY warehouse_id;

SELECT warehouse_id, COUNT(*) AS products, SUM(on_hand) AS units
FROM lesson_stock
GROUP BY warehouse_id
ORDER BY warehouse_id;
```

第一条查询预期有两行，数量为 5 和 8。第二条按仓库聚合。

| 仓库 | 商品种类 | 当前库存 |
| --- | ---: | ---: |
| 1 | 2 | 11 |
| 2 | 1 | 8 |

## 乱序到达怎么办

再写一次第二批相同的完整行，预期汇总不变。如果上游把 9 点的旧快照在 11 点后重放，普通的 `snapshot_at` 字段不会自动阻止旧值覆盖。可在上游按主键和事件版本选出赢家，再整批写入。要审计每次库存变动，还需额外保存事件流水，参见 [Doris 明细模型](/products/doris/syntax/#example)。

## 看计划里的分布

给两条查询分别加上 [EXPLAIN VERBOSE](https://docs.starrocks.io/docs/sql-reference/sql-statements/cluster-management/plan_profile/EXPLAIN/)。在多桶环境中，按仓库等值筛选有机会缩小桶范围。只指定商品号无法直接确定仓库哈希桶。将 `warehouse_id = 1` 加入第一条查询，观察扫描节点的变化。本例只有一个桶，不能据此推算大表的裁剪效果。

资料核对日期：2026-12-19。

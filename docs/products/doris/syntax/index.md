# Apache Doris 明细表与按日销售分析

## 用事件明细计算日销售额 {#example}

某个门店每天上报多条销售事件。金额使用整数分，同一门店同一天的记录必须全部保留。以下 SQL 按 [官方 CREATE TABLE 语法](https://doris.apache.org/docs/3.x/sql-manual/sql-statements/table-and-view/table/CREATE-TABLE/) 编写。按天汇总的金额与重复事件检查已在 Doris 3.0.8 上执行，见[手册实测](/products/doris/#capture)。

在已选择的空练习库中执行一次。单副本和单桶仅适合本例的小型环境。

```sql
CREATE TABLE lesson_sales (
  sale_day DATE NOT NULL,
  store_id INT NOT NULL,
  event_id BIGINT NOT NULL,
  amount_cents BIGINT NOT NULL
)
DUPLICATE KEY(sale_day, store_id)
DISTRIBUTED BY HASH(store_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO lesson_sales VALUES
  ('2026-03-01', 7, 101, 1200),
  ('2026-03-01', 7, 102,  800),
  ('2026-03-01', 8, 103, 1500),
  ('2026-03-02', 7, 104, 2400);
```

`DUPLICATE KEY` 指定排序键。前两条记录具有相同的日期和门店，两笔销售都应该保留。按门店哈希只决定分布，不会消除重复事件。

## 查询与聚合

```sql
SELECT sale_day, COUNT(*) AS events, SUM(amount_cents) AS sales
FROM lesson_sales
WHERE sale_day >= '2026-03-01' AND sale_day < '2026-03-03'
GROUP BY sale_day
ORDER BY sale_day;
```

| 日期 | 事件数 | 销售额（分） |
| --- | ---: | ---: |
| 2026-03-01 | 3 | 3500 |
| 2026-03-02 | 1 | 2400 |

## 写入重试与去重

如果来源承诺 `event_id` 唯一，可以先用下面的查询核对。初始四条记录应返回空集。若 101 被重复上报一次，第一天的金额会变为 4,700 分。直接对金额做 `SUM(DISTINCT amount_cents)` 会误删金额相同的不同交易。

```sql
SELECT event_id, COUNT(*) AS copies
FROM lesson_sales
GROUP BY event_id
HAVING COUNT(*) > 1;
```

## 执行计划与调优

在日报查询前加 [EXPLAIN](https://doris.apache.org/docs/3.x/sql-manual/sql-statements/data-query/EXPLAIN/)。观察日期条件进入哪个扫描节点、聚合是否分阶段、哪些算子需要跨节点交换。当前表没有显式按日期分区，不能从日期排序键推断按日分区裁剪。数据增长后，按保留周期规划分区，再用不同门店分布比较分桶倾斜。

对照 [StarRocks 主键快照](/products/starrocks/syntax/#example)，思考保留每次上报和只保留每件商品的最新状态有什么区别。

资料核对日期：2026-12-19。

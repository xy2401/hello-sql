# YugabyteDB 复合主键与订单时间线

## 查询客户最近的两笔订单 {#example}

查询经常按客户号等值筛选，再按订单时间倒序取少量记录。使用 YSQL 的复合主键表达两项需求。以下 SQL 根据 [官方 YSQL 主键说明](https://docs.yugabyte.com/stable/explore/ysql-language-features/indexes-constraints/primary-key-ysql/) 编写。[手册实测](/products/yugabytedb/#capture)包含分页结果、按客户汇总的金额以及分布式执行计划。

在独立空练习库中建表，时间统一为 UTC。

```sql
CREATE TABLE lesson_orders (
  customer_id BIGINT NOT NULL,
  placed_at TIMESTAMPTZ NOT NULL,
  order_id BIGINT NOT NULL,
  amount_cents BIGINT NOT NULL,
  PRIMARY KEY (customer_id HASH, placed_at DESC, order_id ASC)
);

BEGIN;
INSERT INTO lesson_orders VALUES
  (7, '2026-03-01 09:00:00+00', 101, 1000),
  (7, '2026-03-03 12:00:00+00', 102, 1500),
  (7, '2026-03-03 12:00:00+00', 103, 2000),
  (8, '2026-03-04 08:00:00+00', 104,  600);
COMMIT;

SELECT order_id, amount_cents
FROM lesson_orders
WHERE customer_id = 7
ORDER BY placed_at DESC, order_id ASC
LIMIT 2;
```

预期依次返回订单 102 和 103，金额为 1,500 分和 2,000 分。两笔订单时间相同，订单号决定并列时的顺序。主键只约束三列组合唯一。如果业务要求全局唯一的订单号，需要另行设计约束并评估二级索引写入成本。

## 比较单客与全表聚合

```sql
SELECT customer_id, SUM(amount_cents) AS cents
FROM lesson_orders
GROUP BY customer_id
ORDER BY customer_id;
```

预期客户 7 的汇总为 4,500 分，客户 8 为 600 分。这次没有指定客户，读取范围可能覆盖多个 Tablet。

## 检查分布式读取

```sql
EXPLAIN (ANALYZE, DIST, COSTS OFF)
SELECT order_id, amount_cents
FROM lesson_orders
WHERE customer_id = 7
ORDER BY placed_at DESC, order_id ASC
LIMIT 2;
```

[EXPLAIN 的 DIST 选项](https://docs.yugabyte.com/stable/api/ysql/the-sql-language/statements/perf_explain/) 可展示分布式存储统计。`ANALYZE` 会实际运行语句，本例只对读取使用。比较移除客户过滤条件前后的扫描行数、存储请求与排序开销。不要依据四条记录推算大规模集群的请求数量。

思考一个大客户持续产生绝大多数新增订单的情况。相同客户号会集中到同一哈希值，仍可能形成热点。若拆分为多个逻辑分片，读取最近两笔订单时也需要跨分片合并排序。

资料核对日期：2026-12-19。

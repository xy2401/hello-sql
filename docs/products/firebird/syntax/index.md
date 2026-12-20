# Firebird 写入、查询与部分索引

## 门店的待发货队列 {#example}

在专用的空白练习数据库中运行。示例采用 Firebird 5.0，部分索引需要 ODS 13.1。用 [isql](../cli) 登录后先执行 `SHOW VERSION;`。可用 Firebird 5.0.4 的[手册实测](/products/firebird/#capture)核对汇总结果和访问计划。

```sql
CREATE TABLE dispatch_ticket (
  ticket_id INTEGER PRIMARY KEY,
  warehouse_id INTEGER NOT NULL,
  state_code VARCHAR(8) NOT NULL CHECK (state_code IN ('OPEN', 'SENT')),
  units INTEGER NOT NULL CHECK (units > 0)
);
COMMIT;

INSERT INTO dispatch_ticket VALUES (101, 1, 'OPEN', 3);
INSERT INTO dispatch_ticket VALUES (102, 1, 'OPEN', 5);
INSERT INTO dispatch_ticket VALUES (103, 2, 'OPEN', 4);
INSERT INTO dispatch_ticket VALUES (104, 1, 'SENT', 1);
UPDATE OR INSERT INTO dispatch_ticket
  (ticket_id, warehouse_id, state_code, units)
VALUES (102, 1, 'SENT', 5)
MATCHING (ticket_id);
COMMIT;

SELECT warehouse_id, COUNT(*) AS tickets, SUM(units) AS remaining
FROM dispatch_ticket
WHERE state_code = 'OPEN'
GROUP BY warehouse_id
ORDER BY warehouse_id;
```

| warehouse_id | tickets | remaining |
| ---: | ---: | ---: |
| 1 | 1 | 3 |
| 2 | 1 | 4 |

102 已从待发货变成已发货。再次单独提交同一条 `UPDATE OR INSERT` 和 `COMMIT`，行数应保持 4。这里用主键保证匹配唯一。若业务允许多行匹配，先核对写入语义，再决定是否要用这种写法。

## 让索引只覆盖待发货行

```sql
CREATE INDEX ix_dispatch_open
ON dispatch_ticket (warehouse_id, ticket_id)
WHERE state_code = 'OPEN';
COMMIT;

SET PLAN ON;
SELECT ticket_id, units FROM dispatch_ticket
WHERE state_code = 'OPEN' AND warehouse_id = 1
ORDER BY ticket_id;
SET PLAN OFF;
ROLLBACK;
```

这里只有两条待发货数据，查询仓库 1 应返回单号 101、数量 3。优化器仍可选择扫表。把查询条件中的状态换成 SENT，思考为什么这个仅收录 OPEN 记录的索引无法覆盖已发货行。

生产评估时记录待发货占比、状态变更频率和索引维护成本。条件索引能否被利用取决于查询条件与索引定义的对应关系。参阅 [官方 SQL 语言参考](https://firebirdsql.org/file/documentation/html/en/refdocs/fblangref50/firebird-50-language-reference.html) 与 [Firebird 5.0 部分索引说明](https://firebirdsql.org/file/documentation/release_notes/html/en/5_0/rlsnotes50.html)。

# 分析与分布式 SQL 选型

一家有多间门店的零售商需要扣减库存、展示最新库存和统计每天的销售额。三项需求可以共享订单编号，但对写入、延迟和历史记录的要求不同。选型时先决定哪张表负责确认订单，哪些报表允许延后更新。

## 分析查询从哪里读取

| 产品 | 先尝试的负载 | 决定是否合适的问题 |
| --- | --- | --- |
| [DuckDB](/products/duckdb/) | 在应用进程内读取多份 CSV 或 Parquet 文件 | 一台机器的内存和磁盘能否承载最大的一次聚合？多人服务还需考虑请求隔离。 |
| [ClickHouse](/products/clickhouse/) | 持续追加的交易事件、日志和时间段统计 | 排序键能否有效缩小读取范围？普通 MergeTree 表的主键不强制唯一。 |
| [Apache Doris](/products/doris/) | 保留销售明细，同时支撑按门店和日期聚合的并发看板 | 重复批次在哪里识别？热门门店是否导致个别桶的处理时间过长？ |
| [StarRocks](/products/starrocks/) | 频繁更新商品快照，再关联维度和交易事实 | 同一商品的旧状态延迟到达时如何处理？主键索引与合并需要多少资源？ |

先用 [DuckDB 多文件读取说明](https://duckdb.org/docs/stable/data/multiple_files/overview) 判断现有文件能否直接查询，再看 [ClickHouse 的 MergeTree 机制](https://clickhouse.com/docs/reference/engines/table-engines/mergetree-family/mergetree)、[Doris 的表定义](https://doris.apache.org/docs/3.x/sql-manual/sql-statements/table-and-view/table/CREATE-TABLE/) 和 [StarRocks 主键表](https://docs.starrocks.io/docs/table_design/table_types/primary_key_table/)。Doris 与 StarRocks 都有多种表模型，表中给的是两种对照试验场景。

## 业务事务应由谁确认

| 产品 | 适合先评估的场景 | 需要明确的边界 |
| --- | --- | --- |
| [TiDB](/products/tidb/) | 现有 MySQL 应用需要水平扩展，还要跑较大的报表 | 先核对 SQL 兼容性。配置 TiFlash 时，记录副本就绪状态和实际选择的执行引擎。 |
| [OceanBase](/products/oceanbase/) | 不同业务需要独立的租户和资源配额 | 先确认租户、兼容模式、接入节点或代理。按仓库分区的交易表还要测试跨仓汇总。 |
| [CockroachDB](/products/cockroachdb/) | PostgreSQL 协议应用需要跨故障域运行事务 | 在可串行化事务出现重试错误时，应用能否完整重试并避免重复发送外部通知？ |
| [YugabyteDB](/products/yugabytedb/) | 用 YSQL 同时处理客户事务和按时间排序的最近订单查询 | 分布键能否分散热点？跨区域访问和二级索引读取会增加多少存储请求？ |

可对照 [TiFlash 的复制与读取](https://docs.pingcap.com/tidb/stable/tiflash-overview/)、[OceanBase 的租户连接](https://docs.oceanbase.com/oceanbase-database/V4.3.5-connect-oceanbase-tenant-using-obclient-mysql-compatible-mode)、[CockroachDB 的事务重试](https://docs.cockroachlabs.com/docs/stable/transaction-retry-error-reference) 和 [YugabyteDB 的 YSQL 主键](https://docs.yugabyte.com/stable/explore/ysql-language-features/indexes-constraints/primary-key-ysql/)。能用相同客户端连接两个产品，只说明接入方式相近。还要分别验证迁移脚本、驱动、事务重试和执行计划。

## 实验一 · 重复上报会增加多少销售额

在 [SQLite](/playground/sqlite)、[DuckDB](/playground/duckdb) 或 [PGlite](/playground/pglite) 的查询标签中粘贴下列只读 SQL。每条事件的金额单位为分，事件 101 重放了一次，102 是另一笔金额相同的合法交易。

```sql
WITH events AS (
  SELECT 101 AS event_id, 1200 AS cents
  UNION ALL SELECT 101, 1200
  UNION ALL SELECT 102, 1200
  UNION ALL SELECT 103, 800
), one_per_event AS (
  SELECT DISTINCT event_id, cents FROM events
)
SELECT
  (SELECT SUM(cents) FROM events) AS raw_sum,
  (SELECT SUM(DISTINCT cents) FROM events) AS by_amount,
  (SELECT SUM(cents) FROM one_per_event) AS by_event;
```

应得到 4,400、2,000、3,200。按金额去重会丢掉一笔合法交易。将第二个 101 的金额改成 1,300，再运行。此时同一编号出现两个金额，必须先明确冲突如何处理，例如按上游版本取最新值，或者转交人工核对。仅对整行做去重已经无法回答业务问题。

用 [Doris 销售流水](/products/doris/syntax/#example) 和 [StarRocks 库存快照](/products/starrocks/syntax/#example) 分别考虑原始事件是否应当保留。随后查看 [DuckDB 时间分桶采集记录](/products/duckdb/sample-data-ops?example=02-group-by-all-hll-gapfill) 和 [ClickHouse 稀疏主键采集记录](/products/clickhouse/sample-data-ops?example=01-sparse-pk-keyset-pagination)，检查读路径。

## 实验二 · 并发预留最后一件商品

先在 [双会话图解](/reference/internals/transactions) 选择「争抢库存」，分别让持锁方提交和回滚。再阅读 [OceanBase 的条件扣减](/products/oceanbase/syntax/#example)。将同一仓库的初始库存设为 1，两个请求各预留 1 件，目标是库存非负，并且只有一笔预留最终提交。

在获授权的目标环境中，可按以下问题设计真实的复测。浏览器教学模拟不会测出集群的锁等待、复制延迟或故障恢复时间。

1. 两个独立会话同时执行带库存下限的更新。记录各自的受影响行数、等待时间、错误码和最终库存。
2. 对已成功请求重放相同的业务编号。即使系统返回了可重试的冲突，也应保证最终只有一笔流水。
3. 对照 [TiDB 条件聚合采集记录](/products/tidb/sample-data-ops?example=03-conditional-agg-gapfill)、[CockroachDB 覆盖索引采集记录](/products/cockroachdb/sample-data-ops?example=01-covering-storing-keyset) 与 [YugabyteDB 最近订单示例](/products/yugabytedb/syntax/#example)，设计单客户查询和跨客户报表，分别记录读取范围与存储往返。

## 写下选型结论

记录测试版本、节点与故障域、数据规模、热点比例和并发数。先核对销售额、重复流水和库存下限，再比较提交延迟、查询延迟、报表新鲜度和恢复时间。若同时采用交易库和分析库，还应补测同步中断后的重放与对账。

本页的案例链接区分已采集结果和按文档推演的预期值。后者需要在目标引擎中复测。继续使用 [数据库选型助手](/reference/selection/) 或查看 [扩展、复制与分片](./scaling)。

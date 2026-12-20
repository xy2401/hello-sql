---
title: Docker 与 CLI
description: 对照 22 份历史记录中的客户端命令、采集方式和验证状态，区分服务容器、嵌入式数据库与浏览器 API。
---

# Docker 与 CLI

本页汇总 22 份历史记录，状态分为已验证、部分验证、仅有文档和不适用。查看已采集的查询结果可进入 [查询案例库](/reference/examples/)。其他产品的安装说明和示例见 [数据库目录](/products/)。

| 类别 | 产品 | 代表 CLI / 接口 | 采集方式 |
| :--- | :--- | :--- | :--- |
| 通用关系型 | PostgreSQL、MySQL、MariaDB、SQL Server | `psql`、`mysql`、`mariadb`、`sqlcmd` | 用客户端连接服务容器，建表并验证查询结果 |
| 通用关系型 | Oracle Database | `sqlplus`、`lsnrctl` | 使用 Oracle AI Database Free Lite 镜像中的 `FREEPDB1` |
| 嵌入式关系型 | SQLite | `sqlite3` | 在内存库核对源码标识、聚合结果和主键查询计划 |
| 分布式 SQL | CockroachDB、TiDB | `cockroach sql`、`mysql` | 连接 SQL 节点，查看表结构和执行计划 |
| 分析型数据库 | DuckDB、ClickHouse | `duckdb`、`clickhouse-client` | DuckDB 核对函数目录与内存表的物理计划，ClickHouse 连接服务容器 |
| 时序数据库 | InfluxDB、TimescaleDB | `influx`、HTTP、`psql` | InfluxDB 查询时间点与存储桶，TimescaleDB 检查扩展与执行计划 |
| 全文搜索引擎 | Elasticsearch、OpenSearch | HTTP JSON API | 写入文档，执行搜索和索引检查 |
| 键值存储 | Redis、Valkey | `redis-cli`、`valkey-cli` | 固定数据写入、读取与结构复查 |
| 宽列数据库 | Apache Cassandra、ScyllaDB | `cqlsh`、`nodetool` | CQL 会话与 tracing |
| 文档数据库 | MongoDB、Apache CouchDB | `mongosh`、HTTP JSON API | 执行原生查询并查看执行计划 |
| 图数据库 | Neo4j | `cypher-shell` | Cypher、`SHOW INDEXES` 与 `PROFILE` |
| 浏览器存储 | [IndexedDB](/products/indexeddb/) | 浏览器原生 API | 使用 [IndexedDB 工作台](/playground/indexeddb)，无独立服务容器 |

SQLite 和 DuckDB 各自创建一张订单表，写入三行，筛选金额至少为 1000 的订单。两个引擎都应返回 2 行的合计金额 3800。镜像就绪后，在 WSL 中运行 `node scripts/collect-tooling.js --engine podman --lang sqlite --lang duckdb` 即可复核。

需要复核版本、连接命令和执行状态时，查看对应产品的 Docker 验证记录。浏览器原生 API 的采集环境见 [IndexedDB 示例数据操作](/products/indexeddb/sample-data-ops)。

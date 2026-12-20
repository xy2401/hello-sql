# ClickHouse 总览

ClickHouse 是一款专为实时海量数据在线分析处理（Real-time OLAP）打造的高性能分布式开源列式数据库系统，能够在上千亿级数据规模下实现亚秒级 SQL 交互式查询。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 核心技术点

- **MergeTree 存储引擎家族**：数据按物理排序键（`ORDER BY`）有序存储，后台自动执行多路合并（Merge）。
- **稀疏主键索引（Sparse Primary Index）**：默认每隔 8192 行记录一个索引标记（Mark），全量索引常驻内存。
- **极速 SIMD 向量化计算**：深度优化低级指令，单节点吞吐可达数千万行/秒。

## 适用边界

适合列式分析、聚合与批量写入；更新、删除及事务语义不同于典型 OLTP 关系库。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 clickhouse-22.8、clickhouse-23.8、clickhouse-24.3）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

[示例数据操作](./sample-data-ops)展示 Docker（ClickHouse 25.8）已采集的列式查询结果、颗粒剪枝率（`Granules`）与 `EXPLAIN PLAN indexes = 1` 执行计划，页面展示保存的记录而不连接数据库执行新语句。本产品没有对应的浏览器执行引擎；[🧪 实验台](/playground/)列出本站实际可运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

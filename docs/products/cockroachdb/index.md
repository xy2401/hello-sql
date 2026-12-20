# CockroachDB 总览

CockroachDB 是一款面向云原生时代打造的分布式 SQL 数据库，兼容 PostgreSQL 协议，以极强的故障自愈、多活容灾和默认严格的 Serializable（可串行化）事务隔离级别见长。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合需要分布式事务的关系数据；PostgreSQL 协议兼容不等于所有扩展、运维方式和性能行为都相同。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 cockroachdb-v22.2、cockroachdb-v23.2、cockroachdb-v24.1）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（CockroachDB 25.2.0）实测采集的分布式 SQL 结果与 `EXPLAIN ANALYZE`（含 KV Span 读取计数），[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

# Apache Cassandra 总览

Apache Cassandra 是一款去中心化、高可用、高写入吞吐的分布式宽列（Wide-Column）NoSQL 数据库系统，专为海量时序、日志与高吞吐写入场景设计。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

按访问模式设计分区键，适合分布式写入与键范围读取；CQL 不提供关系库式任意 JOIN，跨分区查询需单独设计。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 cassandra-3.11、cassandra-4.0、cassandra-4.1）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（Apache Cassandra 5.0.9）实测采集的 CQL（含 SAI 索引与 LWT）结果与 `TRACING` 微秒链路剖析，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

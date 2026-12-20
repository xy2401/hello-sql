# TiDB 总览

TiDB 是一款开源分布式关系型 NewSQL 数据库，具备强一致性分布式事务、在线水平弹性伸缩、金融级高可用以及 HTAP（混合事务与分析处理）一体化能力，高度兼容 MySQL 5.7/8.0 协议。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 核心架构分层

- **TiDB Server**：无状态 SQL 计算层，负责 SQL 解析、编译与分布式执行计划生成。
- **TiKV**：分布式事务 Key-Value 存储层，数据按 Region（默认 96MB）自动切分并基于 Multi-Raft 复制。
- **PD（Placement Driver）**：元数据大脑与调度中心，颁发全局单调递增的 TSO 事务时间戳。
- **TiFlash**：列式存储副本，实时接收 TiKV Raft 异步复制日志，支撑实时复杂分析计算。

## 适用边界

适合分布式 SQL 与 MySQL 生态学习；兼容协议不代表 MySQL 的每项特性或执行计划都一致。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 tidb-6.5、tidb-7.1、tidb-7.5）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（TiDB 8.5.0）实测采集的分布式 SQL 结果与 `EXPLAIN ANALYZE` 算子树（含 `cop[tikv]` 下推），[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

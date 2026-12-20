# TimescaleDB 总览

TimescaleDB 是以 PostgreSQL 插件形式存在的时序与事件数据库，将全功能标准 SQL 与针对时序优化的自动分片（Hypertable）、列式压缩完美融合。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合 PostgreSQL 上的时间序列建模与分析；扩展版本、数据库版本和功能许可需分别确认。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 timescaledb-2.0、timescaledb-2.13、timescaledb-2.16）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（TimescaleDB 2.21）实测采集的超表查询结果、Chunk 裁剪与 `SkipScan` 执行计划，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

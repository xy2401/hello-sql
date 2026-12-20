# MariaDB 总览

MariaDB 是由 MySQL 创始人主导的开源关系型数据库分支，在存储引擎丰富度（Aria, ColumnStore）、Galera 同步多主集群与社区治理上与 MySQL 形成差异化竞争。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合关系型业务与 MySQL 生态迁移学习；MariaDB 与 MySQL 已独立演进，复制、特性及 SQL 行为需逐项核对。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 mariadb-10.11、mariadb-10.5、mariadb-10.6）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（MariaDB 11.8 LTS）实测采集的查询结果与 `ANALYZE FORMAT=JSON` 执行计划，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

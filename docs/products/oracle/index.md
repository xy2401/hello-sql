# Oracle Database 总览

Oracle Database 是大型金融、电信及核心 ERP 系统的工业级关系数据库，具备强大的多租户架构（CDB/PDB）、RAC 多活集群与高度精细的性能诊断体系（AWR/ASH）。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合 Oracle SQL、事务与企业数据库能力学习；部署、许可及镜像获取条件需按所选版本确认。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 oracle-ai-database-26ai、oracle-database-12c-r2、oracle-database-19c）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示官方容器（Oracle AI Database 26ai Free Lite）实测采集的查询结果与 `DBMS_XPLAN.DISPLAY_CURSOR` 真实游标执行计划，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

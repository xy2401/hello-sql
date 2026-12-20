# SQL Server 总览

Microsoft SQL Server 是企业级关键业务应用中广泛采用的成熟商业关系数据库管理系统，具备强大的 T-SQL 编程能力、Query Store 性能洞察与 Always On 高可用集群。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合 SQL Server/T-SQL 业务与工具链学习；T-SQL、身份认证及部署要求不能直接套用其他关系库示例。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 sql-server-2016、sql-server-2017、sql-server-2019）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（SQL Server 2022）实测采集的 T-SQL 结果、`STATISTICS IO` 逻辑读页数与实际算子执行计划，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

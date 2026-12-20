# OpenSearch 总览

OpenSearch 是由 AWS 等联合发起的 Apache 2.0 纯开源搜索与分析套件，源自 Elasticsearch 7.10 与 Kibana 分支，提供企业级安全、告警与向量检索插件。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合检索和日志分析；与 Elasticsearch 的接口、插件及版本已独立演进，不能假定跨版本互换。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 opensearch-1.0、opensearch-2.0、opensearch-2.17）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（OpenSearch 3.2.0）实测采集的 JSON DSL 检索/聚合结果与 `"profile": true` 分片级 Lucene 算子耗时，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

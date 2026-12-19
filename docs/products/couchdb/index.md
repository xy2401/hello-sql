# Apache CouchDB 总览

Apache CouchDB 是一款以高容错、纯 HTTP/JSON REST API 和离线双向复制协议为特色的文档型 NoSQL 数据库系统。

## 适用边界

适合 JSON 文档与复制同步；查询索引和冲突处理需要显式设计，跨文档关系查询不等同于关系型 JOIN。

## 版本阅读范围

[完整版本目录](./version/)收录本仓库已有专题（如 couchdb-2.0、couchdb-3.0、couchdb-3.3）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与环境](./install) → [核心概念](./core-concepts) → [命令行工具](./cli) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [完整版本目录](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（Apache CouchDB 3.5.2）实测采集的 Mango `/_find`、MapReduce 视图与 `_bulk_docs` 结果及 `/_explain` 剖析，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./DockerTooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

# SQLite 总览

SQLite 是一款极轻量、自包含、无独立服务器进程、零配置的嵌入式 SQL 数据库引擎，是移动端、桌面软件、边缘计算与浏览器端本地存储的事实标准。

::: tip 浏览器实验
在 [SQLite WASM 工作台](/playground/sqlite) 中编写并执行 SQL。
:::

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 适用边界

适合嵌入式、本地单机数据；浏览器实验使用 SQLite-WASM，文件持久化依赖 OPFS，不能代表多节点服务。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 sqlite-3.35、sqlite-3.37、sqlite-3.38）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

[SQLite WASM 工作台](/playground/sqlite)可以执行本地示例；[示例数据操作](./sample-data-ops)展示容器内 `sqlite3` CLI 实测采集的查询结果、`FTS5 trigram` 检索与 `EXPLAIN QUERY PLAN` 索引树。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

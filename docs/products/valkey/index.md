# Valkey 总览

Valkey 是由 Linux 基金会主导，AWS、Google Cloud、Oracle、爱立信等各大科技公司联合成立的高性能开源内存键值存储项目。它采用极其宽松友好的 **BSD-3-Clause** 开源协议，是 Redis 7.2 开源代码库的正统开源演进分支。

[向量存储与检索](./vectors) · [电影检索与验证](./vectors#movies)

## 核心技术定位

- **100% 协议与客户端兼容**：完全支持 RESP2/RESP3 通信协议，无缝复用既有 Redis 驱动（Jedis, go-redis, redis-py, ioredis）与运维工具。
- **多线程架构深入重构**：Valkey 8.0 针对现代多核多 Socket 服务器硬件进行了深层次的多线程 I/O 与集群元数据同步优化。

## 适用边界

适合键值缓存与数据结构操作；与 Redis 的版本演进需分别阅读，持久化、复制与内存限制需按部署配置确认。

## 版本阅读范围

[版本演进](./version/)收录本仓库已有专题（如 valkey-7.2、valkey-8.0、valkey-9.1）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与切换](./install) → [连接与执行](./cli) → [核心知识](./core-concepts) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [版本演进](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects/) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（Valkey 9.0.5）实测采集的 CLI 命令（含 `HEXPIRE`/`HTTL`）、`COMMANDLOG` 微秒耗时与内存编码剖析，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./docker-tooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

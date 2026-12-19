# InfluxDB 总览

InfluxDB 是针对物联网、运维监控与时序指标设计的高吞吐时序数据库系统（TSDB）。

## 适用边界

面向时间序列写入与时间窗口查询；不同代际的存储和查询接口有差异，示例应与版本页对照。

## 版本阅读范围

[完整版本目录](./version/)收录本仓库已有专题（如 influxdb-1.8、influxdb-2.0、influxdb-3.0）。这些是教学与兼容性对照入口；运行环境的具体版本以安装页、工作台或采集证据为准。

## 推荐学习路线

[安装与环境](./install) → [核心概念](./core-concepts) → [命令行工具](./cli) → [常用查询语法](./syntax/) → [示例数据操作](./sample-data-ops) → [完整版本目录](./version/)。先完成最小示例，再结合 [SQL 方言与跨库常用查询对比](/matrix/sql-dialects) 和版本目录核对选型差异。

## 实验入口与范围

本产品没有对应的浏览器执行引擎；[示例数据操作](./sample-data-ops)展示 Docker（InfluxDB v2.7.12）实测采集的 Flux 时序结果与 `profiler/operator` 算子耗时，[🧪 实验台](/playground/)列出本站实际可在浏览器运行的数据库。 [Docker 验证证据](./DockerTooling)列出本产品已采集结果与缺口；阅读证据不等同于启动服务或证明所有功能已验证。

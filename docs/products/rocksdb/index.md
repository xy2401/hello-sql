# RocksDB 总览

把有序键值存储嵌入应用，按列族分隔事件与索引，针对持续写入、点查和范围读取调整资源。

先用同一批次写入事件和最近事件指针，再按前缀读取。与 [LevelDB](../leveldb/) 比较时，注意哪些数据需要独立的列族、缓存或事务冲突检测。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [RocksDB 10.0.1](./version/rocksdb-10.0.1) 作为版本案例。另见 [官方资料](https://github.com/meta/rocksdb/wiki/Basic-Operations) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="rocksdb" />

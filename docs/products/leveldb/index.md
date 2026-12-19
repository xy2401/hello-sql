# LevelDB 总览

把应用内的字节键和值保存在本地目录。用键的排序组织用户时间线，按前缀连续读取。

用三个阅读事件验证字节排序。对比 [RocksDB](../rocksdb/) 的列族和事务接口，判断一个有序键空间能否覆盖你的读写需求。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [LevelDB 1.23](./version/leveldb-1.23) 作为版本案例。另见 [官方资料](https://github.com/google/leveldb) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="leveldb" />

# Apache HBase 总览

在按行键有序组织的稀疏表中提供随机读写与范围扫描，适合按设备、账户或对象 ID 定位记录。

以设备编号和采集时间编码行键时，哪个前缀可以连续扫描？对照 [LevelDB 的有序键](../leveldb/) 理解字节排序，再观察跨 Region 读取带来的额外成本。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [Apache HBase 2.6.7](./version/hbase-2.6.7) 作为版本案例。另见 [官方资料](https://hbase.apache.org/docs/getting-started/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 实验入口与范围

本页依据官方资料整理。[查看完整示例](./syntax/#example) 可对照输入与预期结果。本站未连接该数据库，未采集目标引擎的运行结果或 Docker 验证记录。

<DatabaseProfile id="hbase" />

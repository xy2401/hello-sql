# Apache HBase 总览

在按行键有序组织的稀疏表中提供随机读写与范围扫描，适合按设备、账户或对象 ID 定位记录。

以设备编号和采集时间编码行键时，哪个前缀可以连续扫描？对照 [LevelDB 的有序键](../leveldb/) 理解字节排序，再观察跨 Region 读取带来的额外成本。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [Apache HBase 2.6.7](./version/hbase-2.6.7) 作为版本案例。另见 [官方资料](https://hbase.apache.org/docs/getting-started/) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

在 HBase 2.6.5 单机环境中，Shell 首次扫描读到 20 和 24。更正后，`get` 按新到旧读到 22 和 24，再次扫描得到 20 和 22。手册以 2.6.7 为版本参照，实测范围限于本地文件系统。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="hbase" />

<DatabaseProfile id="hbase" />

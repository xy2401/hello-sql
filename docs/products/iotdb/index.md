# Apache IoTDB 总览

为设备测点保存带时间戳的观测值，支持按设备、时间区间与窗口汇总传感器数据。

生产线上的两台设备采样频率不同。用同一时间窗口比较读数前，先统一时间精度、设备标签与缺测处理规则。另见 [TimescaleDB](../timescaledb/) 的关系型时序方案。

## 学习路线与适用边界

[安装与切换](./install) · [连接与执行](./cli) · [核心知识](./core-concepts) · [语法与示例](./syntax/) · [版本演进](./version/)

本手册选取 [Apache IoTDB 2.0.11](./version/iotdb-2.0.11) 作为版本案例。另见 [官方资料](https://iotdb.apache.org/UserGuide/latest-Table/SQL-Manual/QuickStart-Only-Sql_apache.html) 和 [连接串与驱动对照](/matrix/connection-strings)。

## 手册实测 {#capture}

在 IoTDB 2.0.11 的表模型中写入温度和湿度。按设备统计，s1 有两条温度记录，平均值为 22，s2 有一条，平均值为 26。输出同时保留了时间范围查询结果。

[阅读示例与预期结果](./syntax/#example)

<ManualEvidence id="iotdb" />

<DatabaseProfile id="iotdb" />

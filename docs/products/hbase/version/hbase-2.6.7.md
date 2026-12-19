# Apache HBase 2.6.7

资料核对日期：2026-12-19。

**发布信息**　[Apache 官方发行列表](https://hbase.apache.org/downloads/)收录了 2.6.7 的服务器、客户端和 Hadoop 3 发行包。本文以该版本讲解升级验收，未对 Apache HBase 执行实际升级。

## 阅读版本记录

按 [2.6.7 官方发行说明](https://downloads.apache.org/hbase/2.6.7/RELEASENOTES.md) 重点核对以下两项变化。

- **Thrift 网关**　运行时依赖切换到 HBase 的 shaded Thrift 组件。使用网关时，盘点客户端依赖、连接池和超时设置，回放 Get、Scan 和错误返回。只验证 Java 原生客户端不足以覆盖这条路径。
- **客户端连接可观测性**　Master 界面与 hbtop 的客户端连接信息有改进。按发行说明检查启用条件、访问权限和相关开销，再调整值班手册。

## 迁移验收

先核对 [JDK 与 Hadoop 兼容矩阵](https://hbase.apache.org/docs/configuration/basic-prerequisites/)。2.5 与 2.6 对 JDK 17 的支持状态有差异。把 Java 升级和服务迁移分开测试，记录每次试验的版本组合。

在独立恢复环境里对同一组表检查列族、版本保留和 TTL。取[固定行键示例](../syntax/#example)对照时间范围起止值与多版本读，再比较大表上的 Region 热点、压缩积压和请求延迟。故障回退应依赖可恢复的原配置和数据副本，避免新旧进程同时读写同一存储目录。

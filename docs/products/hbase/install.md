# Apache HBase 安装与切换

资料核对日期：2026-12-19。

本节以 **Apache HBase 2.6.7** 的单机模式为教学基线，参考 [Apache 官方快速入门](https://hbase.apache.org/docs/getting-started/)。单机模式把 Master、RegionServer 和 ZooKeeper 放进同一个 JVM，在本地文件系统保存数据。以下步骤供已有发行包的练习环境复现。[手册实测](/products/hbase/#capture)使用 2.6.5 容器中的单机配置。

## 选包与准备

1. 查看 [Apache HBase 发行列表](https://hbase.apache.org/downloads/)，区分服务器二进制包、客户端包和源码包。要本地启动服务，需具备相应的服务端程序和配置。计划接入 Hadoop 3 时还要核对所选构建与集群的兼容性。
2. 参考 [JDK 和 Hadoop 支持矩阵](https://hbase.apache.org/docs/configuration/basic-prerequisites/)。本例以 JDK 17 为基础。在 `conf/hbase-env.sh` 中设置与当前机器匹配的 `JAVA_HOME`，避免一套工具使用多套 JDK。
3. 将程序目录与持久数据目录分开。在 `conf/hbase-site.xml` 的 `configuration` 下配置 `hbase.rootdir` 和 `hbase.zookeeper.property.dataDir`，使用同一服务账号可写、不会被定期清理的独立路径。本地根目录可用 `file:///` URI。再次启动练习环境时，检查路径是否仍对应原来的数据副本。

## 安装验证

在已有独立练习目录中核对环境，确认没有连接到共享集群，才启动单机服务。

```bash
java -version
bin/hbase version
bin/start-hbase.sh
jps
bin/hbase shell
```

`jps` 应能看到 HMaster。单机模式下无需另外寻找三个独立的 JVM。默认 Master 状态页面位于本机 16010。进入 Shell 后运行 `status 'simple'` 和 `list`，确认集群可达且当前身份可以读取表清单。随后用[行键示例](./syntax/#example)区分点查和扫描。

`exit` 只结束 Shell。结束自己启动的独立练习实例时，在安装目录运行 `bin/stop-hbase.sh`，等待服务完成关闭后再处理数据目录。

## Docker

本例使用发行包自带的单机模式。若已有容器化集群，请分别核对客户端能否解析 ZooKeeper、Master 和各 RegionServer 发布的主机名。只映射状态页或 ZooKeeper 端口可能让初始检查成功，却无法读取表数据。演练重启前，核对本地数据目录或 HDFS 的持久化配置。单容器的读写结果不能代表多 RegionServer 的故障转移行为。

## 版本切换

切换前记录 JDK、HBase 发行包、Hadoop 配置和客户端依赖。保留原配置及可恢复快照，在独立目录或测试集群上验证恢复。对照 [2.6.7 迁移提示](./version/hbase-2.6.7)，分别检查 Shell、原生客户端以及实际使用的网关，并用同一行键比较列值、版本数和区间扫描结果。

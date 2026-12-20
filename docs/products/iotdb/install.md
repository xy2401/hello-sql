# Apache IoTDB 安装与切换

资料核对日期：2026-12-19。

本页按 **Apache IoTDB 2.0.11** 的普通单机发行包介绍表模型，参考[官方单机部署手册](https://iotdb.apache.org/UserGuide/latest-Table/Deployment-and-Maintenance/Stand-Alone-Deployment_apache.html)。命令供已有测试环境复现。[手册实测](/products/iotdb/#capture)使用容器内的单机服务。

## 准备运行目录

从 [Apache 发行记录](https://iotdb.apache.org/Download/) 核对发行包名称与校验值，选择单独、可写、路径不含空格的目录。2.0.11 将最低 JDK 要求提高到 17，先核对运行服务的账号实际使用的 Java。终端查到的 Java 和服务管理器加载的环境变量可能不同。

```bash
java -version
printf '%s\n' "$JAVA_HOME"
```

普通单机环境由一个 ConfigNode 和一个 DataNode 组成。前者负责配置与节点管理，后者承担数据存储并通过客户端端口接受请求。首次启动前在 `conf/iotdb-system.properties` 中核对节点地址、种子 ConfigNode、数据目录和时间精度。若只供本机练习，可将 `dn_rpc_address` 限制在回环地址，确认 `dn_rpc_port` 为 6667。时间精度涉及已有数据解释，不应在写入后任意更换。

## 启动顺序

以下命令以已解压的普通发行包根目录为起点。先启动配置服务并在日志中确认其可用，再启动数据服务。

```bash
./sbin/start-confignode.sh -d
./sbin/start-datanode.sh -d
```

Windows 的 2.0.11 脚本位于 `sbin/windows/`。Edge 发行包采用独立入口 `start-edge.sh`，不要在同一套目录中混合两种启动流程。

## 安装验证

用[表模型客户端](./cli)连接 DataNode，运行 `SHOW VERSION;` 与 `SHOW CURRENT_SQL_DIALECT;`。预期能读到服务端版本和 TABLE。仅检测 6667 已监听无法确认当前方言和账号权限。再按[温度采样示例](./syntax/#example)写入三条读数，对照两台设备的计数。停止普通单机环境时先停 DataNode 再停 ConfigNode，等待释放本地端口与文件。

## Docker

容器化环境同样需要区分节点间通信地址和应用连接地址。只有本机应用需要访问的 RPC 接口才需要映射到主机。分开记录配置、元数据、时序文件和日志的持久化位置，并检查容器重建后能否恢复。单节点容器验证不能替代[多节点部署](https://iotdb.apache.org/UserGuide/latest-Table/Deployment-and-Maintenance/Cluster-Deployment_apache.html)的故障演练。本页没有依赖容器的操作。

## 版本切换

先备份配置、数据和自定义函数，按[版本说明](./version/iotdb-2.0.11)核对来源版本、JDK 要求与脚本路径。用恢复副本比较同一设备和时间区间的最早读数、最晚读数及有效样本数。若时间整体偏移，先核实客户端时区与精度，再决定是否切换应用连接。

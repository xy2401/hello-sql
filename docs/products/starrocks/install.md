# StarRocks 安装与切换

以下以 StarRocks 3.5 系列、存算一体部署为例。假定 Linux 主机已经具备发行包和配套运行时。这里的命令供已有发行包的环境使用。[手册实测](/products/starrocks/#capture)采用单机容器。

## 先选择存储模式

[官方架构说明](https://docs.starrocks.io/docs/introduction/Architecture/) 区分两条路径。存算一体由 BE 同时负责计算和数据存储。存算分离使用 CN 连接共享存储，配置时需要核对存储卷和访问权限。两者的节点注册命令与容量检查方式不同。本页只使用第一种。

## 准备节点

1. 依据 [3.5 官方发布说明](https://docs.starrocks.io/docs/3.5/release_notes/release-3.5/) 确认 JDK 至少为 17。核对服务账号实际读取的 `JAVA_HOME`，尤其注意系统上存在多个 Java 安装目录的情况。
2. 为 FE 元数据、BE 数据和日志规划独立路径，确认运行账号的权限与剩余空间。回环地址只适用于组件都在同一主机的练习。
3. 对照 `fe/conf/fe.conf` 中的 `query_port` 和 `be/conf/be.conf` 中的 `heartbeat_service_port`。如果已经部署了 Doris，两个产品的常用端口可能冲突，应分别安排地址和端口。

在新集群的发行包根目录中依次启动首个 FE 和一个 BE，检查各自日志后再注册。

```bash
java -version
./fe/bin/start_fe.sh --daemon
./be/bin/start_be.sh --daemon
```

若 BE 还未加入集群，管理员在 FE 的 SQL 会话中登记它的心跳地址。以下仅适用于本机地址与配置完全一致的情况。

```sql
ALTER SYSTEM ADD BACKEND "127.0.0.1:9050";
```

## 安装验证

```sql
SELECT current_version();
SHOW PROC '/frontends';
SHOW PROC '/backends';
```

确认 FE 已选出 Leader，目标 BE 存活，版本和磁盘容量符合预期。查询集群状态可能需要管理权限。普通用户可用 [库存快照](./syntax/#example) 继续验证主键表写入后能否读到更新值。

## Docker

[官方容器入门](https://docs.starrocks.io/docs/quick_start/shared-nothing/) 说明了演示用部署。评估容器环境时，应把集群内部地址与宿主机暴露的查询地址分开记录。FE 元数据和 BE 数据要分别持久化，仅保存 SQL 客户端配置无法恢复表。本页不依赖容器。

## 版本切换

保留配置和元数据备份，并核对支持的源版本与目标补丁。3.5 对 JVM 参数有变化，升级前清理与 JDK 17 不兼容的旧选项。恢复演练要包含主键表、依赖物化视图的报表和正在发布的导入任务。具体限制见 [3.5 迁移笔记](./version/starrocks-3.5) 与 [官方手工部署流程](https://docs.starrocks.io/docs/deployment/deploy_manually/)。

资料核对日期：2026-12-19。

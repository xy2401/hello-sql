# Apache Doris 安装与切换

本节以 3.0 系列的存算一体架构为例，规划一个 Linux 单机教学环境。下列步骤适用于已有发行包。[手册实测](/products/doris/#capture)使用单节点容器，单独列出了资源设置和启动参数。正式服务需另行设计副本、故障域和备份恢复。

## 先分清两个进程

| 进程 | 职责 | 首先检查 |
| --- | --- | --- |
| FE | 接受连接，管理元数据，生成查询计划 | `fe/conf/fe.conf` 中的 `query_port` 与 `meta_dir` |
| BE | 读写本地数据，执行分布式计算 | `be/conf/be.conf` 中的心跳地址与 `storage_root_path` |

按 [官方 3.x 环境检查](https://doris.apache.org/docs/3.x/install/preparation/env-checking/) 核对 Java 17、CPU 指令集、系统打开文件数和虚拟内存映射上限。选择与主机架构匹配的发行包。多网卡环境还需确认两个组件选择了可以互访的地址。单机练习可以按官方示例限定回环网段。

## 启动和注册

在解压后的根目录中确认 `fe`、`be` 两个目录齐全。以有权写入各自元数据和数据目录的服务账号，在两份配置中确认 `JAVA_HOME`。先启动 FE，等日志显示已完成初始化后再启动 BE。

```bash
java -version
./fe/bin/start_fe.sh --daemon
./be/bin/start_be.sh --daemon
```

启动进程后，通过 FE 的 MySQL 接口登录。只有当这个新集群的 `SHOW BACKENDS` 尚未列出目标节点，且实际心跳地址为 `127.0.0.1:9050` 时，才由管理员在 SQL 会话中执行一次注册。

```sql
ALTER SYSTEM ADD BACKEND "127.0.0.1:9050";
```

## 安装验证

```sql
SHOW FRONTENDS;
SHOW BACKENDS;
SELECT 1 AS connection_ok;
```

在管理会话检查 FE 已加入集群且处于存活状态，BE 已上报心跳并具有可用容量。常量查询只验证 SQL 入口。使用 [销售明细示例](./syntax/#example) 再检查写入与读取通路。若创建表时报副本不足，先核对可用 BE 数量及标签，避免为了跑通教学表而调整整个共享集群的默认配置。

## Docker

容器部署要分别考虑 FE 元数据和 BE 数据持久化，并让注册地址从 FE 所在的网络可达。不同容器内的回环地址各自指向本容器。仅映射 9030 不能代替集群内部的心跳网络。本文没有拉取镜像，环境边界见 [官方快速入门](https://doris.apache.org/docs/3.x/gettingStarted/quick-start/)。

## 版本切换

记录各组件的构建号和数据路径。用独立目录还原一份可恢复的测试副本，先核对目标版本的 Java 与升级限制，再回放同一批明细和查询。版本切换前后均需检查存活节点、导入状态与聚合结果。不要让两套二进制同时写同一数据目录。另见 [3.0 的架构选择](./version/doris-3.0)。

资料核对日期：2026-12-19。

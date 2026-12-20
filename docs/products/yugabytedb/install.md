# YugabyteDB 安装与切换

本文用 Linux 单节点说明 YSQL 的接入路径，以 2025.1 系列作为版本对照。命令针对已有、来源可信且与主机架构匹配的发行包。[手册实测](/products/yugabytedb/#capture)使用容器内的单节点服务，下面的发行包安装步骤供独立复现。

## 识别组件

[官方 Linux 快速入门](https://docs.yugabyte.com/stable/quick-start/linux/) 介绍了发行包和单节点启动过程。`yugabyted` 负责组织进程，`yb-master` 管理集群元数据，`yb-tserver` 承载数据与查询服务。`ysqlsh` 是访问 YSQL 的命令行客户端。只安装了 PostgreSQL 客户端的机器可以连接已有服务，但不能据此认定本机已经有 YugabyteDB 节点。

## 准备一次本机练习

核对发行包的系统要求、磁盘空间和数据目录权限。按该发行包的说明从根目录执行安装后配置，之后始终使用相同的 `--base_dir` 指向这套练习数据。下面只指定回环地址，适用于本机的临时开发节点。

```bash
./bin/post_install.sh
./bin/yugabyted start --advertise_address 127.0.0.1 \
  --base_dir "$HOME/yb-sql-lesson"
```

首次启动前选一个尚未使用的路径。若目录已有数据，先确认它属于同一版本的同一集群。主机上还有其他节点时需逐项检查端口。YSQL 的常用端口是 5433，YCQL 使用 9042，不能把两种客户端接到彼此的端口上。

## 安装验证

```bash
./bin/yugabyted status --base_dir "$HOME/yb-sql-lesson"
./bin/ysqlsh -h 127.0.0.1 -p 5433 -U yugabyte -d yugabyte
```

先核对状态命令输出的实际监听地址、端口和认证模式。如果环境启用了加密和认证，使用集群提供的连接信息。连接成功后读取数据库名和版本。

```sql
SELECT current_database(), current_user, version();
```

继续用 [订单时间线](./syntax/#example) 验证 YSQL 建表、写入和查询。单节点数据通路正常，仍然不能证明故障切换与跨区复制达到要求。

## Docker

在容器中，客户端使用的宿主机映射端口可能不同于节点之间通告的服务地址。评估部署方案时需核对节点间可达性、容器内数据目录挂载以及实例重建后能否发现原数据。本例不依赖容器，管理参数见 [官方 yugabyted 参考](https://docs.yugabyte.com/stable/reference/configuration/yugabyted/)。

## 版本切换

将版本目录与数据目录分别管理。停止本页创建的单节点前，结束练习会话并确认目录归属。

```bash
./bin/yugabyted stop --base_dir "$HOME/yb-sql-lesson"
```

比较两个版本时用不同目录分别还原测试样本。跨 PostgreSQL 基线的原地升级涉及 YSQL 系统目录变更，不能只替换可执行文件。参见 [2025.1 迁移笔记](./version/yugabytedb-2025.1)。

资料核对日期：2026-12-19。

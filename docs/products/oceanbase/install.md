# OceanBase 安装与切换

本文以 OceanBase 数据库社区版 4.3.5 的 MySQL 模式为例。已有集群的读者可直接查看 [连接与执行](./cli)。下面说明离线包、部署工具和实例之间的关系。[手册实测](/products/oceanbase/#capture)在容器中启动了单节点社区版实例。

## 离线包与部署工具

按 [官方社区版入门](https://docs.oceanbase.com/oceanbase-database/V4.3.5-quick-start-oceanbase-community-edition) 选择匹配目标 Linux 发行版和 CPU 架构的 All in One 包。解压后先检查包内版本清单。安装工具负责管理组件，数据库进程由部署步骤创建，两者可以独立核查。

对照 [OBD 官方安装说明](https://docs.oceanbase.com/obd/install-obd) 完成工具初始化。以下适用于已经配置当前用户环境文件的机器。

```bash
source "$HOME/.oceanbase-all-in-one/bin/env.sh"
obd --version
obclient --version
obd cluster list
```

在没有目标实例时，先检查本地镜像仓库是否包含所选构建及其依赖，确认离线策略、内存、数据与日志盘规划。使用官方快速部署模式 `obd demo` 前要核对具体 OBD 版本的默认组件和来源。希望固定版本与安装目录时，可按 [配置文件部署](https://docs.oceanbase.com/obd/community-edition-configuration-deployment) 指定组件、节点和路径，准备好独立的配置后再由运维执行部署。

## 安装验证

`obd cluster list` 列出的部署名与业务租户名称可以不同。假定部署名为 `obdemo`，使用以下只读命令查看实际状态与入口。

```bash
obd cluster display obdemo
```

确认 OBServer 的状态正常，以及 ODP 是否已启用。登录时用已分配的普通业务租户账号，检查实际数据库及其兼容模式。

```sql
SELECT VERSION(), DATABASE(), USER();
SHOW VARIABLES LIKE 'ob_compatibility_mode';
```

如果只能进入 `sys` 管理租户，先由管理员确认业务租户和配额，然后再执行 [库存事务](./syntax/#example)。单节点实验不能验证跨可用区失效后的选主与切换。

## Docker

官方快速开始同时给出了容器入口。评估时要区分宿主机映射端口、OBServer 的 SQL 端口与代理端口。容器进程出现并不代表租户初始化完成，还要核对日志、数据卷和可用资源。本页不依赖容器环境。

## 版本切换

数据库、OBD、OBClient 和代理各有版本。先记录四者的实际构建，再对照 [社区版发布说明](./version/oceanbase-4.3.5) 检查组合。用独立恢复环境验证数据、用户权限和分区计划，升级前演练备份恢复与流量切换。更换客户端包不会改变服务端租户的兼容模式。

资料核对日期：2026-12-19。

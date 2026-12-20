# Firebird 安装与切换

Firebird 5.0 有独立服务和嵌入式两种常见用法。下面以独立服务为主，说明如何区分客户端程序、服务和数据库文件。内容根据 [官方快速指南](https://firebirdsql.org/file/documentation/html/en/firebirddocs/qsg5/firebird-5-quickstartguide.html) 和 [5.0 发行说明](https://firebirdsql.org/en/firebird-5-0/) 整理。[手册实测](/products/firebird/#capture)使用容器内的嵌入式引擎，独立服务的安装流程另行说明。

## 准备独立服务

1. 按目标操作系统和 CPU 架构选择同一发行线的服务端软件与客户端工具。Windows 安装器可将服务器注册为系统服务。Linux 发行版可能把命令行客户端拆成单独的软件包。
2. 记录服务账户、安装根目录、数据库数据目录和监听端口。文件权限应授予实际运行服务的账户，应用使用单独创建并授权的数据库用户。
3. 使用专属的空白练习数据库。本文假定管理员已配置 `dispatch` 别名并创建相应数据库。在服务端的 `databases.conf` 中，配置可以是下面的形式。路径应按实际系统调整。

```text
dispatch = /srv/firebird/data/dispatch.fdb
```

定义别名只负责将名字映射到文件，不会自动创建数据库。远程客户端可以只持有别名。嵌入式程序则要确认随程序加载的本地引擎、客户端库和数据文件权限。

## 安装验证

先运行 Firebird 自带的 `isql`，检查工具版本。在部分 Linux 软件包中可执行文件名为 `isql-fb`。它与同名 ODBC 工具的参数不同。

```bash
isql -z
```

若进入交互提示符，输入 `QUIT;` 离开。按 [连接与执行](./cli) 连上练习库后，再检查实际引擎、ODS 磁盘结构版本和当前用户。

```sql
SHOW VERSION;
SELECT CURRENT_USER, RDB$GET_CONTEXT('SYSTEM', 'ENGINE_VERSION')
FROM RDB$DATABASE;
```

仅检查客户端版本不足以证明目标服务已经升级。若本地直接打开文件成功而通过主机名失败，先核对服务是否启动、别名映射、认证配置和端口。

## Docker

容器中的数据库文件路径由容器内的服务器解析。若采用容器部署，需分别管理数据目录、别名配置和备份位置，确认重建实例后仍能恢复数据。实测数据库文件位于容器的临时目录，未测试跨容器恢复。

## 版本切换

切换前在旧环境记录引擎版本、数据库 ODS 和客户端库，验证备份能恢复到独立目录。Firebird 5.0 能读写部分较旧磁盘格式，但新功能受 ODS 限制。保留原文件，在副本中核对约束、触发器、通用查询与客户端兼容性后再切换连接。具体边界见 [5.0 迁移说明](./version/firebird-5.0)。

资料核对日期：2026-12-19。

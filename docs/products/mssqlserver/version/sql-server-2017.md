# SQL Server 2017

> [SQL Server 2017 官方新增功能说明](https://learn.microsoft.com/zh-cn/sql/sql-server/what-s-new-in-sql-server-2017?view=sql-server-ver17)
>
> 本页依据正式 Release 与现有仓库版本证据，整理 SQL Server 2017 的关键变化、兼容边界和升级检查。

## 版本定位

- **发布时间：** 2017 年 10 月
- **维护状态：** 历史版本或兼容基线；实际维护状态以官方页面为准
- **产品线：** SQL Server

## 核心变化

**主要功能与架构演进：**

- 首次正式支持在 Linux 操作系统与 Docker 容器环境跨平台运行
- 引入 Python/R 机器学习服务集成
- 引入自适应查询优化器早期雏形

**工程影响与选型建议：**

> 打破 Windows 独占历史，跨入跨平台与容器化时代。

## 兼容与迁移

- 先完成备份、恢复演练和官方升级预检，不跨越未受支持的中间版本。
- 在副本、分片或集群环境按官方顺序滚动升级，并监控复制、延迟和错误日志。
- 同步核对客户端驱动、扩展、认证、配置参数与存储格式；回滚能力必须在升级前验证。

## 版本确认

不要根据安装包名称或容器标签推断实际版本，应在目标环境执行：

```sql
SELECT @@VERSION;
```

生产记录至少应包含完整版本输出、操作系统或运行时基线、架构，以及所用客户端或驱动版本。

## 官方资料

- [SQL Server 2017 官方新增功能说明](https://learn.microsoft.com/zh-cn/sql/sql-server/what-s-new-in-sql-server-2017?view=sql-server-ver17)

资料核对日期：2026-08-27。

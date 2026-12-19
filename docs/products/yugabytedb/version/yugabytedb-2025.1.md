# YugabyteDB 2025.1 · YSQL 大版本迁移

**发布日期**　[官方 2025.1 STS 发布记录](https://docs.yugabyte.com/stable/releases/ybdb-releases/v2025.1/) 给出的 v2025.1.0.0 发布日期为 2025 年 7 月 23 日。本文用于说明版本边界，未在目标服务端执行升级。

## 两个版本号要分别记录

YugabyteDB 的发布系列与所采用的 PostgreSQL 代码基线是两个独立维度。2025.1 是首个将 YSQL 从 PostgreSQL 11.2 基线迁至 15.0 基线的稳定系列。客户端协议能够握手，不代表所有 SQL、扩展和系统目录查询都兼容。

对照 [2024.1 STS 记录](https://docs.yugabyte.com/stable/releases/ybdb-releases/end-of-life/v2024.1/) 和 [2024.2 LTS 记录](https://docs.yugabyte.com/stable/releases/ybdb-releases/v2024.2/)，先确认当前构建、系统支持范围及升级路径。STS 和 LTS 的维护安排见 [版本规则](https://docs.yugabyte.com/stable/releases/versioning/)。

## 迁移前后的验收

1. 导出应用依赖的扩展、类型和系统目录查询清单，在目标环境实际执行。对照 [PostgreSQL 15 功能说明](https://docs.yugabyte.com/stable/develop/pg15-features/) 检查产品支持范围。
2. 保存关键业务的结果、排序规则和分布式读取统计，包含等值点查、范围扫描以及跨客户汇总。
3. 按 [官方 YSQL 大版本升级流程](https://docs.yugabyte.com/stable/manage/ysql-major-upgrade-local/) 安排 DDL 窗口，明确最终确认前的回退条件。把备份恢复放在独立环境演练，避免将二进制降级当作通用恢复方案。
4. 重新连接长生命周期的连接池并回归事务重试。用相同参数比较结果、执行计划和延迟分位数，再决定是否完成升级。

资料核对日期：2026-12-19。

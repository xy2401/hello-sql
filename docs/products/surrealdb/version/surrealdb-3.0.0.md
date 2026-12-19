# SurrealDB 3.0.0

## 发布信息

[官方 3.0.0 变更记录](https://surrealdb.com/changelog/surrealdb/3.0.0) 标注的发布日期为 2026 年 2 月 17 日。该版本包含新的流式查询规划器。本文关注从 2.x 迁移时的行为复核，不能把服务器版本号直接套用到浏览器 SDK 或 WASM 包。

## 迁移前后对照

1. 按官方变更记录中的迁移指南运行诊断，检查应用的语句、模式定义和旧数据，再对副本进行迁移。
2. 分别使用已有记录 ID、缺失的 ID、未指定 ID 的表作为 UPSERT 目标。先排除 [2.0.5 前后 UPSERT 语义变化](https://surrealdb.com/docs/reference/query-language/statements/upsert) 带来的差异。
3. 用同一份抽样数据检查链接字段、空值、返回集合与排序，再比较执行计划。保存客户端和引擎各自的版本。
4. 验证访问级别和备份恢复路径。保留原库直到目标实例的写入和回读均符合预期。

[浏览器例子](/playground/surrealdb?example=record-links) 使用本站预置引擎。本站未做服务端跨版本迁移。资料核对日期：2026-12-19。

# Firebird 5.0

发布时间为 2024 年 1 月。可查阅 [官方发布公告](https://www.firebirdsql.org/en/news/firebird-5-0-is-released) 及 [5.0 系列发布说明](https://firebirdsql.org/file/documentation/release_notes/html/en/5_0/rlsnotes50.html)。本页说明版本边界，未在本站运行升级流程。

## 引擎和文件格式分别检查

Firebird 5.0 创建的新数据库采用 ODS 13.1。4.0 的 ODS 13.0 文件也能由 5.0 使用，但部分新功能需要新磁盘格式。连接后在 isql 中核对引擎与文件两项信息。

```sql
SHOW VERSION;
SELECT RDB$GET_CONTEXT('SYSTEM', 'ENGINE_VERSION')
FROM RDB$DATABASE;
```

例如，若要使用 [待发货队列的条件索引](../syntax/#example)，要先确认库支持相应的索引元数据。只升级客户端库无法改变服务器上的 ODS。

## 迁移检查

1. 记录源端和目标端的引擎版本、ODS、别名与客户端驱动。保留已验证可恢复的独立备份。
2. 从 4.0 升级时，比较备份恢复和官方支持的 ODS 小版本原地升级流程。原地升级有专门的适用条件，验证先在副本中进行。更早的磁盘格式不能直接套用 13.0 到 13.1 的处理方式。
3. 在副本中复核表约束、触发器、存储过程和关键报表。5.0 增加部分索引、并行维护和 SQL 分析能力，测试并行操作时还要观察业务请求的延迟。
4. 回退计划应保留旧引擎以及它能打开的原始文件。新增写入需要单独对账。

前序版本差异见 [4.0 官方资料](https://firebirdsql.org/en/firebird-4-0/) 与 [3.0 官方资料](https://firebirdsql.org/en/firebird-3-0/)。资料核对日期：2026-12-19。

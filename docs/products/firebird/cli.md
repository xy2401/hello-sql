# Firebird 连接与执行

Firebird 的 `isql` 可以执行普通 SQL、运行批处理文件和显示数据库元数据。以下命令参考 [官方 isql 手册](https://firebirdsql.org/file/documentation/html/en/firebirddocs/isql/firebird-isql.html) 和 [网络连接说明](https://firebirdsql.org/file/documentation/html/en/firebirddocs/qsg5/firebird-5-quickstartguide.html)。这里的网络连接方式供独立服务器使用，[手册实测](/products/firebird/#capture)采用嵌入式连接。

## 网络连接与文件路径

使用已分配给练习用户 `LAB_USER` 的独立数据库。假定服务器监听本机 3050，管理员已注册 `dispatch` 别名。下面用受权限保护的本地口令文件作为示意，应替换为已配置的真实文件路径。

```bash
isql -user LAB_USER -fetch_password /run/secrets/fb_lab -charset UTF8 inet://localhost:3050/dispatch
```

避免将真实口令写入命令参数、版本库和 SQL 脚本。连接远端主机时，客户端只需要提供该服务可识别的别名。若省略主机只写文件路径，原生客户端可能尝试本地嵌入式访问，无法据此判断网络客户端能否完成认证。

## 确认目标数据库

在交互提示符执行下列指令，确认版本和当前账户后再进行读写。

```sql
SHOW VERSION;
SHOW DATABASE;
SHOW TABLES;
SELECT CURRENT_USER AS db_user,
       RDB$GET_CONTEXT('SYSTEM', 'ENGINE_VERSION') AS engine_version
FROM RDB$DATABASE;
ROLLBACK;
```

`SHOW` 是 isql 的命令。通过 JDBC 编写程序时，使用数据库元数据接口或上面的系统查询。若服务版本为 5.0 而 ODS 仍为 13.0，先确认计划使用的功能是否依赖 13.1。

## 事务和计划

执行 [待发货队列示例](./syntax/#example) 建表后，可以仅检查计划，再重新运行真正的查询。示例中的 `SET PLANONLY` 由 isql 解释，开关只在当前工具会话生效。

```sql
SET PLANONLY ON;
SELECT ticket_id FROM dispatch_ticket
WHERE state_code = 'OPEN' AND warehouse_id = 1;
SET PLANONLY OFF;
SELECT COUNT(*) FROM dispatch_ticket;
ROLLBACK;
```

若查询只显示计划，没有结果表，先检查是否仍开启 PLANONLY。默认情况下，isql 会自动提交成功的 DDL。演练表结构变动时可显式使用 `SET AUTODDL OFF;` 并安排提交边界。普通写入仍应明确选择 `COMMIT;` 或 `ROLLBACK;`。退出时 `QUIT;` 回滚未提交的事务，`EXIT;` 会提交，操作前先检查有没有尚未确认的修改。

## 批处理脚本

```bash
isql -user LAB_USER -fetch_password /run/secrets/fb_lab -charset UTF8 -bail -input report.sql inet://localhost:3050/dispatch
```

`-bail` 使非交互式脚本遇错停止。此前已提交的部分不会被自动撤销。批量导入需要自行设计可重跑的边界，并检查进程退出状态和实际写入条数。

资料核对日期：2026-12-19。

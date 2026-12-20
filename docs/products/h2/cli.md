# H2 连接与执行

下面用发行包中的 `org.h2.tools.Shell` 学习 JDBC 会话。操作参考 [官方命令行教程](https://www.h2database.com/html/tutorial.html) 和 [Shell 的参数定义](https://github.com/h2database/h2database/blob/version-2.3.232/h2/src/main/org/h2/tools/Shell.java)。[手册实测](/products/h2/#capture)用 Shell 核对版本，再用 RunScript 执行小票示例。

## 建立交互连接

确认当前目录下已有目标 JAR，在终端启动一次 Shell。这里使用新的本地内存库，示例中的空口令仅供这个临时会话使用。

```bash
java -cp h2-2.3.232.jar org.h2.tools.Shell -url jdbc:h2:mem:orders -user sa -password ""
```

在提示符中输入下列 SQL，每条以分号结束。先确认引擎版本和当前身份，再检索当前模式中的表。

```sql
SELECT H2VERSION() AS engine_version, CURRENT_USER AS db_user;
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema = 'PUBLIC'
ORDER BY table_name;
```

一个全新的内存库在 PUBLIC 下应当还没有用户表。如果出现旧数据，检查 JDBC 名称、连接池和启动时是否执行了初始化脚本。

## 理解提交和回滚

以下几条语句应在同一会话内运行。先单独建表，避免建表带来的事务提交干扰读数。

```sql
CREATE TABLE stock_probe (
  sku VARCHAR(12) PRIMARY KEY,
  units INTEGER NOT NULL CHECK (units >= 0)
);
INSERT INTO stock_probe VALUES ('A1', 5);
COMMIT;
SET AUTOCOMMIT FALSE;
UPDATE stock_probe SET units = units - 2 WHERE sku = 'A1' AND units >= 2;
SELECT units FROM stock_probe WHERE sku = 'A1';
ROLLBACK;
SELECT units FROM stock_probe WHERE sku = 'A1';
SET AUTOCOMMIT TRUE;
```

第一次查询预期得到 3，第二次恢复到 5。修改 `WHERE` 中的门槛再试一次。若没有足够库存，预期更新行数为 0。应用侧同样可以通过 JDBC 的 `executeUpdate()` 返回值判断业务条件是否满足。

## 为什么另一个终端看不到这张表

独立运行两次 `java` 命令会启动两个 JVM。即使 URL 都使用 `mem:orders`，它们也各自创建内存库。若要测试两个连接读写同一份数据，可以在同一个测试进程中同时持有两条 JDBC 连接。跨进程共享则要选择 TCP 服务等适当方式。

对于文件库，连接示例如下。地址末尾的选项用于防止拼写错误时创建空库。通过交互式提示输入实际用户名和密码，不把口令放入命令历史。

```text
jdbc:h2:file:./data/orders;IFEXISTS=TRUE
```

执行完业务语句后明确提交或回滚，再用 Shell 的 `exit` 结束会话。继续阅读 [订单快照写入与汇总](./syntax/#example) 和 [H2 官方 SQL 命令](https://www.h2database.com/html/commands.html)。

资料核对日期：2026-12-19。

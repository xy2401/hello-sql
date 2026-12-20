# HSQLDB 连接与执行

SqlTool 用连接配置中的短名称选择数据源。以下步骤采用 [HSQLDB 官方 SqlTool 教程](https://hsqldb.org/doc/2.0/util-guide/sqltool-chapt.html) 的 RC 文件机制。[手册实测](/products/hsqldb/#capture)使用 SqlTool 的内联配置连接 2.7.0 内存库。

## 区分配置名与库名

在发行包根目录准备 `demo.rc`。示例仅用于临时内存库，不放入实际服务口令。

```text
urlid dispatch
url jdbc:hsqldb:mem:dispatch
username SA
password
```

```bash
java -jar lib/sqltool.jar --rcFile=demo.rc dispatch
```

第一个 `dispatch` 是本地工具选择配置的标识。URL 后面的 `dispatch` 是内存数据库名。可以只把 `urlid` 和命令末尾的名称改成 `lab`，而不改变 URL 的含义。如果 URL 为 `jdbc:hsqldb:hsql://db.example:9001/dispatch`，末尾的名字则由远程服务器解析。

## 验证当前会话

在同一次 SqlTool 会话逐条输入。先完成建表和基准数据提交，再对其中一行演示回滚。

```sql
CALL DATABASE_VERSION();
CREATE MEMORY TABLE queue_probe (
  task_id INTEGER PRIMARY KEY,
  state_code VARCHAR(12) NOT NULL
);
INSERT INTO queue_probe VALUES (7, 'ready');
COMMIT;
SET AUTOCOMMIT FALSE;
UPDATE queue_probe SET state_code = 'done' WHERE task_id = 7;
SELECT * FROM queue_probe;
ROLLBACK;
SELECT * FROM queue_probe;
```

预期先读到 `done`，再读到 `ready`。默认情况下 SqlTool 不自动提交 SQL 修改。若结果一直是 `done`，检查命令行是否设置自动提交，以及实际执行的语句是否在同一会话中。

## 脚本和退出

同一批次需要建表、导入与查询时，将命令保存到同一文件，例如 `queue.sql`，再运行以下命令。若脚本面向持久库，应在合适的边界明确写出 `COMMIT` 或 `ROLLBACK`。

```bash
java -jar lib/sqltool.jar --rcFile=demo.rc dispatch queue.sql
```

交互会话可以用单独一行的 `\q` 退出。每次从命令行启动新的 JVM，`mem:` 都会创建独立环境，即便配置名相同也看不到上次的数据。对于长期运行的 JVM，默认关闭最后一条 JDBC 连接不会自动关闭整个目录。首个连接可按需要指定 `shutdown=true`，或在独占的维护场景安排显式关库。不要在连接池的普通业务请求中执行 `SHUTDOWN`。

通过 [运行指南](https://hsqldb.org/doc/2.0/guide/running-chapt.html) 检查 `file:` 与 `mem:` 的边界，或用 [派送清单示例](./syntax/#example) 验证多行输入和有序聚合。

资料核对日期：2026-12-19。

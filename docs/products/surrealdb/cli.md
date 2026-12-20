# SurrealDB 连接与执行

一条查询要先确定三件事。连接的是哪个引擎，使用哪个命名空间，读写哪个数据库。即使表名与键都相同，切换其中一项也可能读到完全不同的记录。

## 用内存会话完成一次查询

下列步骤供已经具备所需工具与内嵌引擎的环境参考。整个例子应在同一个 `surreal sql` 会话内执行。[手册实测](/products/surrealdb/#capture)使用原生 CLI 的内存模式，独立服务的认证和持久化步骤另行说明。

```bash
surreal sql --endpoint memory --namespace demo --database course --pretty
```

在空的练习数据库中创建一个讲师与一门课程。第二条语句里的 `teacher:ada` 指向第一条记录。请保留冒号和未加引号的记录标识，避免把它变成普通文本。

```sql
CREATE teacher:ada SET name = 'Ada';
CREATE course:metrics SET title = '指标设计', instructor = teacher:ada;
SELECT title, instructor.name AS speaker FROM course:metrics;
INFO FOR DB;
```

预期第三条语句返回标题「指标设计」和讲师 Ada。最后一条列出当前数据库的定义信息。已存在同名 ID 时，重复 CREATE 会产生冲突。想继续修改讲师姓名，可在同一个会话中执行以下语句。

```sql
UPDATE teacher:ada SET name = 'Ada L.';
SELECT title, instructor.name AS speaker FROM course:metrics;
```

第二次取到的姓名应为 Ada L.。若订单或合同需要保留当时的名称，可以另外保存签署时的快照字段。

## 连接已有服务

本机已经运行独立服务时，可以显式指定 `ws://127.0.0.1:8000`，用相应的环境变量传入身份凭据。以下命令只展示连接参数，实际权限需要与目标用户的认证级别匹配。

```bash
surreal sql --endpoint ws://127.0.0.1:8000 --namespace demo --database course --auth-level database
```

`--auth-level database` 要求相应的数据库级身份，不能凭选择命名空间就获得访问权限。连接报错时先确认端口、协议、认证级别与用户名来源。若连接成功但读不到数据，先在有权限的前提下核对 `INFO FOR DB` 和记录 ID。一个新内存会话不会看到另一进程中的数据。

## 返回值与退出

将多条语句分开运行，逐项确认结果。交互式输出可能带有数组和记录标识，应用程序不宜依赖字段的显示顺序。退出前确认需要持久化的改动已有可靠副本。官方资料见 [SQL 命令行](https://surrealdb.com/docs/reference/cli/db/commands/sql) 与 [服务端参数](https://surrealdb.com/docs/reference/cli/db/commands/start)。

资料核对日期：2026-12-19。

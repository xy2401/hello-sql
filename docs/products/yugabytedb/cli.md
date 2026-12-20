# YugabyteDB 连接与执行

YSQL 使用 PostgreSQL 协议。发行包内的 `ysqlsh` 支持 SQL 和反斜杠元命令。这里假定已按 [单节点说明](./install) 准备本机练习库，实际地址以集群配置为准。以下示例根据 [官方 ysqlsh 文档](https://docs.yugabyte.com/stable/api/ysqlsh/) 整理。[手册实测](/products/yugabytedb/#capture)用 `ysqlsh` 连接了单节点实例。

## 从终端进入 YSQL

```bash
./bin/ysqlsh -h 127.0.0.1 -p 5433 -U yugabyte -d yugabyte
```

`-U` 对应用户，`-d` 对应数据库。连接托管或远程集群时应采用已分配的应用角色，并核对 TLS 与证书要求。数据库和用户同名只是本机例子的约定。团队共享服务应单独创建有必要读写权限的练习角色。

```text
\conninfo
\dn
\dt
```

这三条元命令分别显示当前连接、可见 schema 和表。每行直接回车执行，不要在后面追加 SQL 分号。在 SQL 会话继续确认搜索路径和引擎版本。

```sql
SELECT version(), current_database(), current_user;
SHOW search_path;
```

若查询报表名不存在，即使数据库名正确，也要确认表位于哪个 schema。生产脚本可使用限定名，避免依赖不同登录角色的默认路径。

## 运行一份可重复的核对脚本

执行 [订单时间线示例](./syntax/#example) 的初始建表和写入后，将以下查询单独保存为 `check-orders.sql`。

```sql
SELECT customer_id, COUNT(*) AS orders, SUM(amount_cents) AS cents
FROM lesson_orders
GROUP BY customer_id
ORDER BY customer_id;
```

```bash
./bin/ysqlsh -h 127.0.0.1 -p 5433 -U yugabyte -d yugabyte \
  -v ON_ERROR_STOP=1 -f check-orders.sql
```

示例数据中客户 7 有三笔订单、总额 4,500 分，客户 8 有一笔 600 分的订单。`ON_ERROR_STOP` 可使脚本在 SQL 错误时停止。若需要整批写入的原子性，应另外使用显式事务。

## 定位连接和查询问题

- 客户端无法握手时检查端口、连接管理器和认证选项，确认没有连到 YCQL 或管理页面。
- 只读查询慢时比较条件是否包含哈希键，以及 [分布式执行计划](https://docs.yugabyte.com/stable/api/ysql/the-sql-language/statements/perf_explain/) 中的存储读取请求数。
- 事务发生可重试冲突时，从明确的事务边界开始处理，并确保外部副作用可去重。退出交互会话使用 `\q`。

资料核对日期：2026-12-19。

# StarRocks 连接与执行

本文使用 MySQL 客户端访问已有 StarRocks 3.5 FE，示例库叫 `retail`。请根据实际地址、账号和证书策略配置连接。命令来自官方资料与示例设计。[手册实测](/products/starrocks/#capture)使用 MySQL 协议连接 StarRocks 3.5.21。

## 确认客户端和实例

```bash
mysql --version
mysql --protocol=TCP -h 127.0.0.1 -P 9030 -u analyst -p
```

第一条命令展示本机客户端版本。第二条把连接指向 FE 的查询口。账号需由管理员预先创建，`analyst` 只作示例。若通过代理访问，应使用代理监听的地址和端口。密码在终端提示时输入。

```sql
SELECT current_version();
SHOW CATALOGS;
SHOW DATABASES;
USE retail;
SELECT DATABASE();
SHOW TABLES;
```

使用 [官方 current_version 函数](https://docs.starrocks.io/docs/sql-reference/sql-functions/utility-functions/current_version/) 确认 StarRocks 版本。协议兼容可能导致客户端欢迎信息中的版本看起来像 MySQL。查看实际表前还要确认所在 Catalog，外部数据目录与内部数据库即使名称相同也可能指向不同对象。

## 从管理视角判断可用性

有权限的用户可以检查 [SHOW PROC](https://docs.starrocks.io/docs/sql-reference/sql-statements/cluster-management/nodes_processes/SHOW_PROC) 返回的角色、存活状态和最近一次心跳。

```sql
SHOW PROC '/frontends';
SHOW PROC '/backends';
```

上面的第二条适用于存算一体环境。使用存算分离集群时，请检查 `SHOW PROC '/compute_nodes'` 以及共享存储的可访问性。常量查询成功只表示 SQL 入口工作正常，不能单独证明数据文件可读。

## 核对一次库存同步

在 [库存快照示例](./syntax/#example) 完成两批写入后，查询表定义并按仓库查看结果。表定义中要确认主键包含仓库号和商品号，分桶列也要出现在主键内。

```sql
SHOW CREATE TABLE lesson_stock;
SELECT warehouse_id, SUM(on_hand) AS units
FROM lesson_stock
GROUP BY warehouse_id
ORDER BY warehouse_id;
```

预期一号仓有 11 件，二号仓有 8 件。如果一号仓变为 20 件，检查是否把同一个商品的旧值 9 也计入了总量，例如误建为明细表。

## 复现慢查询

把只读报表保存到本地 `stock-report.sql`，从命令行运行以便和交互会话对比。

```bash
mysql --protocol=TCP -h 127.0.0.1 -P 9030 -u analyst -p \
  --database=retail --batch < stock-report.sql
```

记录执行时间时同时标出数据规模、是否刚完成批量导入、统计信息更新时间与资源组。需要比较不同执行计划时，先在同一个会话中复现查询并保留参数，再将结果与历史基线逐项核对。

资料核对日期：2026-12-19。

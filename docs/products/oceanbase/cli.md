# OceanBase 连接与执行

以下采用已有的社区版 MySQL 租户与 OBClient。[手册实测](/products/oceanbase/#capture)使用 OBClient 连接 MySQL 模式的练习租户。端口与账号形式可查 [官方 OBClient 连接指南](https://docs.oceanbase.com/oceanbase-database/V4.3.5-connect-oceanbase-tenant-using-obclient-mysql-compatible-mode)。

## 直连节点与经过代理

示例假设业务租户是 `retail`，业务库为 `shop`，账号为 `analyst`，集群名为 `shop_cluster`。两条命令任选适合环境的一条，将示例域名替换成实际入口。`-p` 用于交互式输入口令。

```bash
obclient -h ob.example -P 2881 -u 'analyst@retail' -p -A shop
```

默认直连 SQL 口通常是 2881。若由 ODP 代理路由，还可能需要在用户名里附加集群名。

```bash
obclient -h proxy.example -P 2883 -u 'analyst@retail#shop_cluster' -p -A shop
```

代理地址、集群名和租户名共同决定目标。用户名始终作为一个参数传入，避免脚本解析特殊字符。`-A` 关闭客户端启动时的对象名预读取，适合对象很多的库。

## 检查会话上下文

```sql
SELECT USER() AS login_name, DATABASE() AS db_name, VERSION() AS build;
SHOW VARIABLES LIKE 'ob_compatibility_mode';
SHOW VARIABLES LIKE 'autocommit';
SHOW TABLES;
```

如果数据库为空或表名对不上，先核对连接串中的租户，再核对库名与表权限。相同的数据库名可以存在于不同租户中。不要因为客户端能够登录就直接执行库存更新。

## 复查一次库存预留

在 [库存示例](./syntax/#example) 里创建测试表并执行回滚后，使用相同连接检查数据。

```sql
SELECT warehouse_id, product_id, stock
FROM lesson_inventory
WHERE warehouse_id = 1
ORDER BY product_id;
```

第一行应为商品 101、库存 8，第二行为商品 102、库存 2。若在另一个会话检查，需确认原事务是否已提交，以及读取方是否还处于旧快照中。批量核对可以将只读查询保存为 `check-stock.sql`，在客户端使用 `source check-stock.sql` 执行。

## 定位常见问题

| 现象 | 首先核实 |
| --- | --- |
| 节点直连成功，代理失败 | 代理入口、集群路由与账号格式 |
| 查询成功，建表失败 | 目标数据库与建表授权 |
| 更新影响零行 | 主键是否命中、库存条件是否成立 |
| 等待或超时 | 事务是否长时间未结束、是否争抢同一行 |

更新失败时先判断事务是否还能继续。提交阶段超时，应查找唯一业务请求的最终状态，避免无条件重发扣减。完成验证后结束未完成的事务并退出客户端。

资料核对日期：2026-12-19。

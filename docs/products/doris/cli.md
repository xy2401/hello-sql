# Apache Doris 连接与执行

使用已有 MySQL 客户端访问 FE。本文的命令按 [官方 MySQL 协议连接说明](https://doris.apache.org/docs/3.x/db-connect/database-connect/) 整理，适用于已部署好的教学实例。采集器通过同一协议连接 FE，并在写入前确认 BE 在线，见[手册实测](/products/doris/#capture)。

## 打开会话

```bash
mysql --protocol=TCP -h 127.0.0.1 -P 9030 -u analyst -p
```

示例假设管理员已准备 `analyst` 账号与 `retail` 练习库。`127.0.0.1` 表示从 FE 所在主机连接。远程访问时应替换为经过批准的服务地址，按服务端的证书设置选择 TLS 参数。使用 `-p` 后在提示符输入密码，不把密码放进查询文件或命令历史。

| 现象 | 判断方法 |
| --- | --- |
| 客户端尝试使用本机 socket | 明确指定 TCP，核对主机名和客户端默认配置 |
| 握手阶段立即断开 | 核对目标为 FE 查询口，避免连到 HTTP 或心跳端口 |
| 登录成功但缺少表 | 逐级核对 Catalog、数据库、表名和账号权限 |

## 确认数据来源

```sql
SHOW CATALOGS;
SWITCH internal;
USE retail;
SHOW TABLES;
SELECT DATABASE() AS current_db;
```

`internal` 用于本地表。若团队同时挂载了外部 Catalog，两个同名数据库可能来自不同存储系统。先确认目录再执行写操作。管理人员还可以用 [SHOW FRONTENDS](https://doris.apache.org/docs/3.x/sql-manual/sql-statements/cluster-management/instance-management/SHOW-FRONTENDS/) 查看节点版本和角色，避免误用驱动报告的兼容版本。

## 运行与核对示例

在独立练习库执行一次 [明细建表与造数](./syntax/#example)。随后可从终端直接运行只读核对命令。

```bash
mysql --protocol=TCP -h 127.0.0.1 -P 9030 -u analyst -p \
  --batch -D retail \
  -e 'SELECT COUNT(*) AS rows_seen, SUM(amount_cents) AS cents FROM lesson_sales'
```

初次写入后应有四行，共 5,900 分。把建表、写入和报表查询分别保存在独立脚本中，日常复查只执行读脚本。Doris 明细表允许重复键，第二次执行相同的写入会放大金额。若数量与预期不一致，按 `event_id` 分组查看重复记录，并核对上游是否多次投递。

## 分析报表慢在哪里

先保留原 SQL，在它前面加 `EXPLAIN`。定位扫描表、过滤条件和数据交换算子，再结合运行时 Profile 判断是扫描量过大，还是少数节点拖慢整体。计划中的估计行数不能当成实际耗时。完成后用 `quit` 退出，已有表不会随客户端关闭而消失。

资料核对日期：2026-12-19。

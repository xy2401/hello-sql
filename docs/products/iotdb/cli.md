# Apache IoTDB 连接与执行

资料核对日期：2026-12-19。

本页采用 Apache IoTDB 2.0.11 的表模型客户端。下面列出根据[官方单机指引](https://iotdb.apache.org/UserGuide/latest-Table/Deployment-and-Maintenance/Stand-Alone-Deployment_apache.html)整理的命令。[手册实测](/products/iotdb/#capture)使用 `start-cli.sh` 连接 2.0.11 单机服务。准备一个有权查看测试库的账号，执行建表演示前再核对写入权限。

## 连接 DataNode

从发行包根目录执行。假设已分配账号 `reader`，端口是 DataNode 的 RPC 端口 6667，密码按本地受控方式提供。不要将真实密码放入文档或终端历史。

```bash
./sbin/start-cli.sh -h 127.0.0.1 -p 6667 -u reader -sql_dialect table
```

在对应版本的 Windows 发行包中，可从 `sbin/windows/start-cli-table.bat` 进入表模型。若更改过端口或使用多节点部署，请向管理员确认应用可访问的 DataNode 地址和客户端认证要求，不能直接套用节点内部通信端口。

## 检查会话

```sql
SHOW VERSION;
SHOW CURRENT_SQL_DIALECT;
SHOW DATABASES;
```

按[官方维护命令](https://iotdb.apache.org/UserGuide/latest-Table/User-Manual/Maintenance-commands_apache.html)核对版本和方言。如果当前模型是 TREE，退出后加上 `-sql_dialect table` 重新连接。树模型的 `root` 路径与这里的表名有不同的对象解析规则。

确认 `course_iot` 数据库已经由[建模与写入示例](./syntax/#example)创建后，再运行下面的只读检查。

```sql
USE course_iot;
SHOW TABLES;
DESC readings DETAILS;
SELECT time, sensor_id, temperature
FROM readings
WHERE sensor_id = 's1'
ORDER BY time DESC
LIMIT 2;
```

在原始样本中，设备 s1 有两条温度读数，按时间倒序是 24 和 20。若已执行更正示例，第一条读数将发生变化。每次重新连接都应确认选中的数据库，避免在另一个同名表上验证。

## 怎样定位空结果

1. 先确认当前身份能看到数据库和目标表。若表定义不含 `sensor_id`，请检查连接地址与样本版本。
2. 按设备取最近两条明细，比较实际时间与预期时间。时间区间为空时，检查 UTC、设备本地时间和会话显示时区。若用整数时间戳，还要核实服务器配置的精度。
3. 将筛选范围改为左闭右开，明确结束时刻是否属于下一窗口。把 `COUNT(*)` 和 `COUNT(temperature)` 放在一起比较，前者用于记录数，后者核对非空温度值。
4. 记录错误时保留 SQL、服务端版本、方言和时区。把凭据和真实设备标识替换为测试值，才便于在另一套开发环境复现。

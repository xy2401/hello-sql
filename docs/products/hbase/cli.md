# Apache HBase 连接与执行

资料核对日期：2026-12-19。

本节使用 HBase 2.6.7 自带的 `hbase shell`，命令来自[官方单机指南](https://hbase.apache.org/docs/getting-started/)和[数据模型说明](https://hbase.apache.org/docs/datamodel/)。[手册实测](/products/hbase/#capture)使用 2.6.5 单机模式复核了 Shell 的写入、范围扫描和多版本读取。

## 确认连接到哪套集群

HBase Shell 读取运行目录和客户端配置。在工程环境中，确认 `HBASE_CONF_DIR` 指向预期目录，检查其中的 `hbase-site.xml` 和依赖的 Hadoop 配置，尤其是 ZooKeeper 地址、客户端端口和 znode 根路径。以下例子采用 ZooKeeper 引导方式。先用测试集群账号执行只读命令。

```bash
bin/hbase version
bin/hbase shell
```

进入 Shell 后逐行输入，不要复制提示符。表、行键和列的字符串加引号。这里使用 HBase Shell 自己的命令格式。

```text
version
status 'simple'
list
help 'get'
help 'scan'
```

`bin/hbase version` 主要用于核对本地工具版本。还要对照服务端部署记录与 Master 页面。若集群使用默认端口，ZooKeeper 客户端通常走 2181，RegionServer 的 RPC 通常走 16020，Master 的 16010 则用于网页状态查看。实际值以部署配置为准，详见[官方参考手册](https://hbase.apache.org/docs/single-page/)。

## 从一行开始

假设已在独立库完成[课程设备表](./syntax/#example)的创建与写入，先读取表描述，再查指定设备。

```text
exists 'course_meter'
describe 'course_meter'
get 'course_meter', 's01#202603010800', {COLUMN => 'm:temp'}
scan 'course_meter', {STARTROW => 's01#202603010800', STOPROW => 's01#202603010900', COLUMNS => ['m:temp'], LIMIT => 5}
```

核对三个位置。第一，表定义中有列族 `m`。第二，点查只应包含行键 `s01#202603010800` 的温度。第三，扫描包含 08:00 和 08:30 两个时间点，09:00 位于结束边界。行键是字符串编码的业务标识，输出里的单元格时间戳用于选择版本，两者不一定相同。

## 查不到数据时

- 集群状态可用但访问表超时，检查客户端能否解析指定 RegionServer 的地址。通过跳板只转发 ZooKeeper 可能不足以完成读取。
- 表存在但列没有值，先移除列限定符做一次单行 Get，再核对大小写、列族与应用使用的字节编码。
- 一次扫描返回过多行时，先确定起止行键，再加列投影和少量返回上限。扫描整表做计数可能耗时很长。
- 退出使用 `exit`。共享环境下不要执行集群停止命令。

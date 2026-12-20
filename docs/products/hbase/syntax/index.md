# HBase 行键、范围查询与多版本

本页命令使用 Apache HBase 2.6.7 Shell。字段与行键由教学数据定义。[手册实测](/products/hbase/#capture)用 2.6.5 Shell 验证了扫描边界与更正后的两个版本。先阅读[连接与执行](../cli)确认目标集群。

## 只取一台设备的一小时温度 {#example}

设备编号和业务时间拼成固定宽度的行键。使用空白练习环境，先检查表名。若已经存在同名表，请停止并另取名称。

```text
exists 'course_meter'
```

仅在确认表不存在后执行。列族 `m` 最多保留三个版本。为展示更正过程，下面显式指定单元格版本时间戳。

```text
create 'course_meter', {NAME => 'm', VERSIONS => 3}
put 'course_meter', 's01#202603010800', 'm:temp', '20', 1772352000000
put 'course_meter', 's01#202603010830', 'm:temp', '24', 1772353800000
put 'course_meter', 's01#202603010900', 'm:temp', '27', 1772355600000
put 'course_meter', 's02#202603010800', 'm:temp', '26', 1772352000000
scan 'course_meter', {STARTROW => 's01#202603010800', STOPROW => 's01#202603010900', COLUMNS => ['m:temp']}
```

| 预期行键 | m:temp |
| --- | ---: |
| s01#202603010800 | 20 |
| s01#202603010830 | 24 |

结束行键不包含在常规正向扫描范围内。s02 排在 s01 的键区间之后。若改为设备号不补零的编码，`s10` 会排在 `s2` 前面。理解这一点比背诵扫描参数更重要。

## 按行读取更正历史

```text
put 'course_meter', 's01#202603010830', 'm:temp', '22', 1772353860000
get 'course_meter', 's01#202603010830', {COLUMN => 'm:temp', VERSIONS => 2}
```

预期读到同一单元格的两个版本，较新的值为 22，较旧的为 24。默认只看最新版本时，08:00 到 09:00 的两条温度是 20 与 22。按数字解码后在应用端计算，均值为 21。若把两次更正都当成新采样参与平均，就会改变统计口径。

## 调优方向

热点设备持续写入同一个行键前缀时，先观察 Region 分布和单台服务的写入压力。分桶可让写入分散到不同键区间，但查询单设备时间段可能需要多个 Scan 再合并。面对大范围统计，可按天预聚合，保留明细用于追溯，不要将一次小表扫描的响应时间外推到整套集群。

参考 [Apache 数据模型](https://hbase.apache.org/docs/datamodel/)、[2.6.7 Scan 参数](https://github.com/apache/hbase/blob/rel/2.6.7/hbase-shell/src/main/ruby/shell/commands/scan.rb) 和 [Get 参数](https://github.com/apache/hbase/blob/rel/2.6.7/hbase-shell/src/main/ruby/shell/commands/get.rb)。可对照 [IoTDB 的同类采样](/products/iotdb/syntax/#example) 理解设备标签和手工行键的区别。

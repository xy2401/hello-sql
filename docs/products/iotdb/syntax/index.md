# IoTDB 表模型与设备采样

本节按 [IoTDB 官方 SQL 快速入门](https://iotdb.apache.org/UserGuide/latest-Table/SQL-Manual/QuickStart-Only-Sql_apache.html) 和 [数据写入语义](https://iotdb.apache.org/UserGuide/latest-Table/Basic-Concept/Write-Updata-Data_apache.html)整理，目标为 2.0.11 的 TABLE 方言。[手册实测](/products/iotdb/#capture)记录了设备分组结果和写入更正值后的时间序列。

## 两台传感器在一小时内各测到了什么 {#example}

用有建库权限的独立练习账号，从[表模型会话](../cli)开始。若已有同名数据库，请换用新的名称，避免覆盖历史观测。下列语句在同一会话、同一时区内依次执行。

```sql
CREATE DATABASE course_iot;
USE course_iot;

CREATE TABLE readings (
  time TIMESTAMP TIME,
  sensor_id STRING TAG,
  room_name STRING ATTRIBUTE,
  temperature DOUBLE FIELD,
  humidity DOUBLE FIELD
);

INSERT INTO readings (sensor_id, room_name, time, temperature, humidity) VALUES
  ('s1', 'east', '2026-03-01 08:00:00', 20.0, 60.0),
  ('s1', 'east', '2026-03-01 08:30:00', 24.0, 58.0),
  ('s2', 'west', '2026-03-01 08:00:00', 26.0, 51.0);
```

这里 `sensor_id` 区分设备。`room_name` 是设备属性。若房间变化也必须按每个采样时刻保留，应将其作为随时间变化的观测或单独记录位置历史。

```sql
SELECT sensor_id, COUNT(*) AS sample_count,
       COUNT(temperature) AS valid_count,
       AVG(temperature) AS mean_temp
FROM readings
WHERE time >= 2026-03-01 08:00:00
  AND time <  2026-03-01 09:00:00
GROUP BY sensor_id
ORDER BY sensor_id;
```

| sensor_id | sample_count | valid_count | mean_temp |
| --- | ---: | ---: | ---: |
| s1 | 2 | 2 | 22 |
| s2 | 1 | 1 | 26 |

取两个设备均值的平均数得到 24。若按全部观测点计算，平均数是 70 除以 3。两者不同，是因为 s1 的样本数更多。选择口径时要说明每台设备还是每次观测拥有相同权重。

## 修正已写入的观测值

```sql
INSERT INTO readings (sensor_id, time, temperature)
VALUES ('s1', '2026-03-01 08:30:00', 22.0);

SELECT time, temperature, humidity
FROM readings
WHERE sensor_id = 's1'
ORDER BY time;
```

同一设备和同一时间再次写入温度会更新该字段。预期 s1 仍有两条记录，第二个温度变为 22，湿度仍为 58，再次分组的温度均值变为 21。若业务要求追踪每次更正，还需单独保留原始上报记录。

## 查看执行计划

在前面的分组查询之前加 `EXPLAIN`，观察时间条件和字段裁剪。再加入单一 `sensor_id` 的等值条件，比较读取范围和聚合位置。真实数据中还应比较设备数量、测点稀疏程度与迟到写入对扫描量的影响。对照 [TimescaleDB](/products/timescaledb/) 和 [InfluxDB](/products/influxdb/) 时保持时间区间、时区和缺测策略一致。

# HSQLDB 查询、聚合与调优

## 把包裹按配送顺序合并 {#example}

每件包裹有唯一编号，同一路线允许多个包裹使用相同站序。配送员需要按站序打印包裹清单，出现并列时按包裹编号排序。使用 [SqlTool](../cli) 新开一份 2.7.4 内存库。这里的 `LISTAGG` 需要 2.7.4。[手册实测](/products/hsqldb/#capture)使用 2.7.0 和同一组包裹，聚合表达式写成 `GROUP_CONCAT(parcel_id ORDER BY stop_no, parcel_id SEPARATOR ',')`，其余排序与筛选条件相同。

```sql
CREATE MEMORY TABLE parcel (
  parcel_id VARCHAR(8) PRIMARY KEY,
  route_code VARCHAR(8) NOT NULL,
  stop_no INTEGER NOT NULL CHECK (stop_no > 0),
  delivered BOOLEAN NOT NULL
);
INSERT INTO parcel VALUES
  ('P12', 'E', 2, FALSE),
  ('P11', 'E', 1, FALSE),
  ('P13', 'E', 2, FALSE),
  ('P14', 'W', 1, FALSE);
UPDATE parcel SET delivered = TRUE WHERE parcel_id = 'P12';
COMMIT;

SELECT route_code, COUNT(*) AS pending,
       LISTAGG(parcel_id, ',') WITHIN GROUP
         (ORDER BY stop_no, parcel_id) AS manifest
FROM parcel
WHERE delivered = FALSE
GROUP BY route_code
ORDER BY route_code;
```

| route_code | pending | manifest |
| --- | ---: | --- |
| E | 2 | P11,P13 |
| W | 1 | P14 |

外层 `ORDER BY` 排序的是路线。`WITHIN GROUP` 决定一个聚合值内部的包裹顺序。把 P12 改回未送达后，E 线路应得到 `P11,P12,P13`。如果只按站序排序，后两件可能互换位置。

## 从汇总回查明细

```sql
SELECT parcel_id, stop_no FROM parcel
WHERE route_code = 'E' AND delivered = FALSE
ORDER BY stop_no, parcel_id
FETCH FIRST 1 ROW ONLY;
```

应当选出 P11。若要求返回首站全部包裹，限制一行就不合适，应先求本路线未送达记录的最小站序，再按该站序过滤。

## 观察访问路径

```sql
CREATE INDEX parcel_dispatch
ON parcel (route_code, delivered, stop_no, parcel_id);
EXPLAIN PLAN FOR
SELECT parcel_id, stop_no FROM parcel
WHERE route_code = 'E' AND delivered = FALSE
ORDER BY stop_no, parcel_id;
```

先检查计划是否利用路线和状态缩小范围，再比较排序开销。四行数据仅能用来熟悉输出。正式评估需保留高峰路线的包裹数和已送达比例。

更多细节见 [HyperSQL 官方用户指南](https://hsqldb.org/doc/2.0/guide/guide.html) 中的 LISTAGG、FETCH 与 EXPLAIN PLAN FOR 条目。

# HSQLDB 2.7.4

发布日期为 2024 年 10 月 25 日。根据 [官方项目主页](https://hsqldb.org/) 和 [2.7.4 用户指南](https://hsqldb.org/doc/2.0/guide/guide.html)，这个版本引入 LISTAGG、ANY_VALUE 和带模板的 CAST 等 SQL:2023 功能。本文选取有序聚合做迁移演练。[手册实测](/products/hsqldb/#capture)在 2.7.0 上确认 `LISTAGG` 不可用，并用 `GROUP_CONCAT` 核对了派送清单。下方 2.7.4 语句待在对应版本复核。

## 验证有序聚合

```sql
CALL DATABASE_VERSION();
SELECT LISTAGG(sku, ',') WITHIN GROUP (ORDER BY seq_no, sku)
FROM (VALUES ('C', 2), ('B', 2), ('A', 1)) AS items(sku, seq_no);
```

预期字符串为 `A,B,C`。第二个排序条件用于处理相同序号。用 ANY_VALUE 取某一组中的任意值时，不应把它当成按顺序得到的第一件商品。

## 迁移检查

- 复核 `hsqldb.jar` 与 `sqltool.jar` 来自兼容的发行包。运行在 Java 8 上的旧应用要核对 JAR 的编译目标。
- 替换原来的字符串聚合写法时，逐项比较分隔符、NULL、重复值、并列顺序和超长字符串的处理。
- 若来自 2.7.0 之前的版本，核对区域时区与日期时间精度。保留业务日期边界和夏令时切换附近的样例。
- 持久库先保留可恢复副本，再用目标版本回放 [配送清单](../syntax/#example) 和业务脚本。根据 [官方运行指南](https://hsqldb.org/doc/2.0/guide/running-chapt.html) 区分客户端与数据库的生命周期。

资料核对日期：2026-12-19。

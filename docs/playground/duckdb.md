---
pageClass: playground-page
aside: false
---

# DuckDB-Wasm 工作台

在「查询 1」选择「按日期汇总 CSV 订单」即可使用内置的 5 笔订单。默认查询显示已发布课程的报名人数，其中只有状态为 `active` 的报名计入活跃人数。

<DatabaseWorkbench engine="duckdb" title="DuckDB 浏览器分析工作台" />

## 核对统计结果

「SQL 从入门到进阶」有 3 名报名者，只有 1 名仍处于活跃状态。平均进度按全部报名者和章节组合计算，缺少进度时记 0。尝试在聚合前直接筛选活跃报名，再观察报名总数是否改变。

工作台已在内存中注册 `hello-sql-orders.csv`。按天汇总应得到 2026-03-01 的 2 笔订单、销售额 200，以及 2026-03-02 的 3 笔订单、销售额 220。把 `region` 加入查询和分组，可以进一步比较两个地区。

## 导入文件

工作台使用本地打包的单线程 DuckDB-Wasm。导入后文件按原文件名注册。根据自己的文件名选择下列一条语句运行。

```sql
SELECT * FROM read_csv_auto('orders.csv') LIMIT 20;
SELECT * FROM read_json_auto('events.json') LIMIT 20;
SELECT * FROM read_parquet('metrics.parquet') LIMIT 20;
```

官方资料：[DuckDB-Wasm](https://duckdb.org/docs/stable/clients/wasm/overview)、[查询 API](https://duckdb.org/docs/current/clients/wasm/query)。

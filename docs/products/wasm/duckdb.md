# DuckDB-Wasm

同一份订单文件可以回答两个不同的问题。哪天卖得多？两天合计，哪个地区卖得多？

## 按日期分组

打开 [DuckDB 订单实验](/playground/duckdb?example=csv-analysis) 并点击「运行」。工作台已把包含 5 笔订单的 `hello-sql-orders.csv` 注册到内存中，可以直接用 `read_csv_auto` 查询。

| 日期 | 订单数 | 销售额 |
| --- | ---: | ---: |
| 2026-03-01 | 2 | 200 |
| 2026-03-02 | 3 | 220 |

## 换一个分组维度

在同一工作台运行以下查询，按地区汇总两天的订单。

```sql
SELECT region, COUNT(*) AS orders, SUM(amount) AS sales
FROM read_csv_auto('hello-sql-orders.csv')
GROUP BY region
ORDER BY sales DESC;
```

华东有 3 笔，共 265。华北有 2 笔，共 155。两次汇总的销售额都是 420。替换分组字段后先核对总额，可以快速发现漏行或重复统计。

## 使用自己的文件

浏览器中的查询只能读取当前工作区可以访问的文件。导入 CSV 后，先用 `LIMIT 5` 核对文件名和字段，再替换上面的 `region` 与 `amount`。直接填写电脑上的绝对路径无法让网页获得文件访问权。

本站运行单线程内存工作区，重新初始化时会再次注册示例文件。个人导入的文件需重新选择。更多用法见 [DuckDB 产品手册](/products/duckdb/) 和 [DuckDB-Wasm 官方文档](https://duckdb.org/docs/stable/clients/wasm/overview)。

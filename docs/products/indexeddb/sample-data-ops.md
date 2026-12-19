---
title: IndexedDB 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# IndexedDB 示例数据操作

这里展示 Headless Chrome 158.0 已采集的结果。前七个案例使用 IndexedDB，第八个案例单独测试 Worker 中的 [OPFS 文件读写](/products/wasm/opfs)。保留这条记录便于对照原始采集数据，文件读写耗时不能当作 IndexedDB 查询耗时。

<SampleDataWorkbench dataset-url="/sample-data/browser.json" />

## 数据与运行范围

| 案例 | 观察重点 |
| --- | --- |
| 01、02 | [复合索引倒序分页和合法键](./syntax/queries#pagination)。上一页的最后一条订单是否重复出现，缺失的优惠码是否进入索引 |
| 03 | [键游标分桶](./syntax/analytics#aggregation)。没有请求的 15 分钟窗口仍有一行，计数为 0 |
| 04 | [跨仓库关联](./syntax/analytics#window)。每位 VIP 客户最多返回两笔已支付订单 |
| 05、06 | [标签与前缀查询](./syntax/queries#json)。同一件商品需同时满足数量和单价条件 |
| 07 | [重复键处理](./syntax/writes#upsert)。跳过重复操作编号后，同一事务仍可写入新编号 |
| 08 | Worker 使用 `createSyncAccessHandle()` 写入并校验 64 字节文件，独立于上面七个数据库案例 |

`keysExamined` 和 `recordsDeserialized` 是采集脚本统计的游标、请求和记录数量。实际解释见 [查询诊断](./syntax/explain#explain)。源文件见 [样例输入](https://github.com/xy2401/hello-sql/tree/main/demos/browser/samples) 和 `scripts/capture-browser-samples.mjs`。

本站 [IndexedDB 工作台](/playground/indexeddb) 使用图书与课程数据。要直接运行示例，可从 [按作者查书](/playground/indexeddb?example=author-books) 开始。

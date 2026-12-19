---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Browser Database 示例数据操作

查看真实无头浏览器（Headless Chrome 158.0 · Chromium IndexedDB & Dedicated Web Worker OPFS）在 `http://127.0.0.1` 安全与跨源隔离（COOP/COEP）上下文中实测采集的查询结果、游标扫描键数（`keysExamined`）、结构化克隆反序列化对象数（`recordsDeserialized`）及微秒/毫秒级耗时剖析。对应键序规则与事务生命周期守则见[常用查询语法](./syntax/)，在线实时运行见 [🧪 实验台](/playground/indexeddb)。

<SampleDataWorkbench dataset-url="/sample-data/browser.json" />

## 数据与运行范围

本组包含 8 段在真实 Chromium V8 与浏览器存储引擎中执行的 JavaScript 用例，覆盖复合数组索引 `['status', 'created_at', 'order_id']` 配合 `IDBKeyRange.bound(..., true)` 开区间倒序游标深分页、W3C 合法键边界（`null` 与缺失字段静默不入二级索引、空字符串 `""` 正常入索引、`boolean` 键抛 `DataError`）、`openKeyCursor()` 免反序列化仅扫索引键完成 15 分钟空桶补零与去重、跨 `['customers', 'orders']` 单一 `readonly` 事务横向获取每位 VIP 客户 Top-2 订单、`multiEntry: true` 标签数组索引叠加单元素多条件校验、Unicode `'\uffff'` 左前缀范围扫描、`store.add()` 通过 `event.preventDefault()` 拦截 `ConstraintError` 防止整个外层事务回滚，以及在 Dedicated Web Worker 中获取 OPFS `createSyncAccessHandle()` 执行同步二进制读写与刷盘。

复现脚本与原始输入见 [demos/browser/samples](https://github.com/xy2401/hello-sql/tree/main/demos/browser/samples) 与 `scripts/capture-browser-samples.mjs`。

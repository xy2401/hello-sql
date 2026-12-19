# IndexedDB 查询与存储诊断

IndexedDB 没有直接返回执行计划的接口。可以在查询中记录游标访问了多少个键、其中有多少符合条件、操作耗时多久。参照 [历史采集结果](../sample-data-ops) 与 [执行计划对比](/matrix/sql-dialects/explain) 理解不同统计方式的差异。

## 1. 统计游标访问量 {#explain}

以下函数配合 [请求与游标辅助函数](./#helpers) 使用。`keysExamined` 是代码访问的索引键数，`recordsReturned` 是通过谓词判断的键数。一次访问对应一个索引项，存在 `multiEntry` 索引时可能有多个项指向同一条记录。

```javascript
async function profileKeyCursor(index, range, predicate) {
  const t0 = performance.now();
  let keysExamined = 0;
  let recordsReturned = 0;
  let cursor = await reqToPromise(index.openKeyCursor(range));
  while (cursor) {
    keysExamined += 1;
    if (predicate(cursor.key)) recordsReturned += 1;
    cursor = await continueCursor(cursor);
  }
  return {
    keysExamined,
    recordsReturned,
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}
```

例如，在 [预置书单](../) 上遍历整个作者索引再判断 `key === 'Ada'`，需要访问 4 个键。把范围限定为 `IDBKeyRange.only('Ada')` 后，初始数据只需访问 2 个键。两种写法都能找到两本书。统计大幅减少时，进一步比较相同数据量、相同缓存条件下多次执行的耗时。

## 2. 事务与升级

| 现象 | 先检查什么 |
| --- | --- |
| `TransactionInactiveError` | 在发起下一次请求前，是否等待了其他任务或已经提交 |
| 请求触发 `success`，刷新后看不到数据 | 事务有没有触发 `abort`，查询时的来源与库名是否相同 |
| `indexedDB.open()` 提示 `blocked` | 旧标签页是否仍占用连接，是否处理了 `versionchange` 并关闭连接 |
| `ConstraintError` | 主键或唯一索引是否冲突，是否需要更新已存在的记录 |

## 3. 配额和持久化

```javascript
async function inspectStorage() {
  const estimate = await navigator.storage?.estimate?.();
  const persisted = await navigator.storage?.persisted?.();
  return { usageBytes: estimate?.usage, quotaBytes: estimate?.quota, persisted };
}
```

[StorageManager 的估算值](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate) 覆盖当前来源的多种存储。`persisted` 表示是否已获得持久化存储资格。用户仍可主动清除数据，应用应保留导出或 [同步](../local-first) 的能力。

若需排查文件句柄占用或浏览器引擎降级，可另看 [OPFS 与配额](/products/wasm/opfs) 及 [浏览器引擎能力对比](/matrix/browser-wasm)。

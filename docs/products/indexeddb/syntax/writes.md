# 事务写入、幂等与删除

本章使用 [辅助函数](./#helpers) 处理原生请求和事务事件。可以对照 [幂等写入与返回行](/matrix/sql-dialects/upsert) 和 [采集案例](../sample-data-ops) 查看重复主键如何影响同一事务中的其他写入。

## 1. 单事务批量写入 {#insert}

先准备好数据，再开启 `readwrite` 事务。事务中途如果等待网络响应或计时器，浏览器可能已经自动提交，后续写入会抛出 `TransactionInactiveError`。

```javascript
async function saveBooks(db, rows) {
  const tx = db.transaction('books', 'readwrite');
  const books = tx.objectStore('books');
  const done = txDone(tx);
  try {
    for (const row of rows) books.put(row);
  } catch (error) {
    // 例如某条记录缺少主键，put() 在创建请求前就可能同步抛错。
    tx.abort();
    await done.catch(() => {});
    throw error;
  }
  await done;
}
```

`rows` 中每本书都要有 `isbn`。如果希望整批成功或整批撤销，还应像上例一样处理同步异常。单独的文件读写无法纳入 IndexedDB 事务，参见 [OPFS 文件访问](/products/wasm/opfs)。

## 2. 事务内读改写 {#update}

在同一个读写事务中读取订单，在内存中修改字段后用 `put()` 写回整个对象。作用域重叠的读写事务会按顺序执行。

```javascript
async function markOrderPaid(db, orderId, paidAtIso) {
  const tx = db.transaction('orders', 'readwrite');
  const store = tx.objectStore('orders');
  const existing = await reqToPromise(store.get(orderId));
  if (!existing) return { updated: false };

  existing.status = 'PAID';
  existing.paidAt = paidAtIso;
  await reqToPromise(store.put(existing));
  await txDone(tx);
  return { updated: true };
}
```

## 3. 重复键和幂等写入 {#upsert}

`put()` 写入时会替换同主键的旧记录。希望保留第一次写入的内容时，可以在以操作编号为主键的 `idempotency_keys` 仓库上使用 `add()`。只在明确允许跳过重复键时，才对该请求的 `error` 事件调用 `preventDefault()`，取消默认的中止事务行为。`stopPropagation()` 只阻止事件向上冒泡。

```javascript
function tryIdempotentInsert(store, record) {
  return new Promise((resolve, reject) => {
    const req = store.add(record);
    req.onsuccess = () => resolve({ applied: true, key: req.result });
    req.onerror = event => {
      if (req.error?.name === 'ConstraintError') {
        event.preventDefault();
        event.stopPropagation();
        resolve({ applied: false, reason: 'ConstraintError: duplicate key' });
        return;
      }
      reject(req.error);
    };
  });
}
```

该函数返回一次请求的结果。需要确认最终写入状态，还要等待事务完成。如果仓库另有唯一索引，`ConstraintError` 也可能由其他唯一性约束引发，需要核实冲突字段。参见 [IDBTransaction](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction)。

## 4. 删除与范围清理 {#delete}

`store.delete(key)` 删除一条主键记录，也可以传入键区间。按二级索引过滤时可通过读写游标调用 `cursor.delete()`。以下例子分别假设审计日志以规范化的 UTC 时间字符串为主键，以及订单仓库有 `by_status_created_id` 复合索引。

```javascript
// 1. 按主键区间批量清理过期日志
async function pruneLogsBefore(db, cutoffIso) {
  const tx = db.transaction('audit_logs', 'readwrite');
  await reqToPromise(tx.objectStore('audit_logs').delete(IDBKeyRange.upperBound(cutoffIso, true)));
  await txDone(tx);
}

// 2. 通过二级索引游标条件删除草稿订单
async function deleteExpiredDrafts(db, cutoffIso) {
  const tx = db.transaction('orders', 'readwrite');
  const idx = tx.objectStore('orders').index('by_status_created_id');
  const range = IDBKeyRange.bound(['DRAFT'], ['DRAFT', cutoffIso], false, true);
  let cursor = await reqToPromise(idx.openCursor(range));
  while (cursor) {
    await reqToPromise(cursor.delete());
    cursor = await continueCursor(cursor);
  }
  await txDone(tx);
}
```

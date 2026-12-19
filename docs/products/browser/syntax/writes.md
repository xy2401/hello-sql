# 事务写入、幂等与 OPFS

本页整理浏览器端 IndexedDB 与 OPFS 的变更类操作（C / U / D），重点覆盖事务自动提交避坑、`store.put` vs `store.add` 幂等防重（含 `event.preventDefault()` 保活事务）以及 Dedicated Web Worker 内的 OPFS 高吞吐同步读写。跨库对照见 [幂等写入与返回行](/matrix/sql-dialects/upsert)，实测结果见 [Browser Database 示例数据操作](../sample-data-ops)，在线实验见 [🧪 实验台](/playground/indexeddb)。

## 1. 事务写入与 OPFS 同步句柄 {#insert}

- **单事务批量写入**：将多条 `store.put()` / `store.add()` 合并进同一个 `readwrite` 事务提交，避免每条记录独立开启事务导致频繁刷盘（`fsync`）。
- **严防 `TransactionInactiveError`**：网络请求（`fetch`）、定时器（`setTimeout`）或异步哈希（`crypto.subtle.digest`）必须在开启 `db.transaction(...)` **之前**全部完成，否则事件循环微任务清空会触发事务提前自动提交并导致后续写入报错。
- **OPFS 高吞吐同步读写（SQLite-WASM / 大文件持久化基石）**：在 **Dedicated Web Worker** 内调用 `(await root.getFileHandle(name, { create: true })).createSyncAccessHandle()` 获取同步读写句柄：
  - **`createSyncAccessHandle()` 仅在 Dedicated Web Worker 中可用**（主线程调用未定义或报错）；
  - 同一文件同一时刻仅允许持有 **1 个独占同步句柄**，用毕必须在 `finally` 中调用 **`handle.close()`** 释放锁。

```javascript
// Dedicated Web Worker 内使用 OPFS SyncAccessHandle 执行低开销同步写入
async function writeOpfsChunk(fileName, bytes) {
  const root = await navigator.storage.getDirectory();
  const fileHandle = await root.getFileHandle(fileName, { create: true });
  const accessHandle = await fileHandle.createSyncAccessHandle();
  try {
    accessHandle.truncate(0);
    accessHandle.write(bytes, { at: 0 });
    accessHandle.flush();
  } finally {
    accessHandle.close(); // 必须关闭，否则同文件后续无法再次获取独占句柄
  }
}
```

---

## 2. 事务内读改写（局部更新） {#update}

IndexedDB 没有类似 SQL `UPDATE ... SET col = col + 1` 或 MongoDB `$set` 的字段级原子操作符；局部更新必须在同一个 `readwrite` 事务内完成“读取对象 → 修改属性 → `store.put()` 回写”，借助 IndexedDB 对同一 ObjectStore 的 `readwrite` 事务串行化保证隔离性：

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

---

## 3. 幂等写入：`store.put` 覆盖 vs `store.add` 严格防重 {#upsert}

- **覆盖 Upsert 用 `store.put(doc)`**：主键已存在时覆盖旧记录，不存在时插入新记录。
- **严格幂等首插防重用 `store.add(doc)`**：主键或唯一索引冲突时触发 `ConstraintError`。
- **事务保活红线（必调 `event.preventDefault()`）**：在 `readwrite` 事务内对 `add()` 的 `request.onerror` **如果不调用 `event.preventDefault()`**，即便 JS 层捕获了错误，该错误事件仍会冒泡到外层 `IDBTransaction` 并导致**整个事务被强制 `abort` 回滚**！

```javascript
// readwrite 事务内安全防重：捕获 store.add() 的 ConstraintError 并调用 event.preventDefault() 保住同事务其他写入
function tryIdempotentInsert(store, record) {
  return new Promise((resolve, reject) => {
    const req = store.add(record);
    req.onsuccess = () => resolve({ applied: true, key: req.result });
    req.onerror = event => {
      if (req.error?.name === 'ConstraintError') {
        event.preventDefault(); // 阻止冒泡终止整个 IDBTransaction！
        event.stopPropagation();
        resolve({ applied: false, reason: 'ConstraintError: duplicate key' });
        return;
      }
      reject(req.error);
    };
  });
}
```

---

## 4. 删除与范围清理 {#delete}

- **按主键或键区间删除**：单条删除用 `store.delete(key)`；按时间或前缀批量清理可直接传 **`store.delete(IDBKeyRange.bound(startKey, endKey))`**（无需逐条反序列化）；整表清空用 `store.clear()`。
- **按条件游标删除**：需依据二级索引筛选并删除时，在 `readwrite` 事务中打开游标并调用 **`cursor.delete()`**。

```javascript
// 1. 按主键区间批量清理过期日志（零反序列化开销）
async function pruneLogsBefore(db, cutoffIso) {
  const tx = db.transaction('audit_logs', 'readwrite');
  await reqToPromise(tx.objectStore('audit_logs').delete(IDBKeyRange.upperBound(cutoffIso, true)));
  await txDone(tx);
}

// 2. 通过二级索引游标条件删除草稿订单
async function deleteExpiredDrafts(db, cutoffIso) {
  const tx = db.transaction('orders', 'readwrite');
  const idx = tx.objectStore('orders').index('by_status_created_id');
  const range = IDBKeyRange.bound(['DRAFT', '', ''], ['DRAFT', cutoffIso, '\uffff']);
  let cursor = await reqToPromise(idx.openCursor(range));
  while (cursor) {
    await reqToPromise(cursor.delete());
    cursor = await continueCursor(cursor);
  }
  await txDone(tx);
}
```

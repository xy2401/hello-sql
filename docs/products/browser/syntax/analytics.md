# 免反序列化分桶、关联与 Top-N

IndexedDB 没有内置 `GROUP BY`、`COUNT(*) FILTER`、`JOIN` 或窗口函数；若直接 `store.getAll()` 拉出数万个大对象在 JS 中统计，**结构化克隆反序列化（Structured Clone Deserialization）**会严重阻塞主线程或 Worker。本页汇总浏览器端零反序列化键游标统计、跨 ObjectStore 事务内横向关联与 Top-N 范式。

## 1. 免反序列化键游标聚合、去重与 15 分钟分桶补零 {#aggregation}

按数据规模与统计复杂度分层选型（跨库对照见 [聚合、去重与区间分桶](/matrix/sql-dialects/aggregation)）：

- **精确区间计数**：直接调用 **`index.count(IDBKeyRange.bound(...))`**，在底层 LevelDB / SQLite 存储层直接计数，**零 JS 对象反序列化**。
- **仅基于索引列分组/去重**：使用 **`index.openKeyCursor(range)`** 扫描复合索引键 `[ts, statusCode, clientId]`，只传回轻量索引键元组 `cursor.key`，不读取完整文档体（覆盖索引思想）。
- **15 分钟连续分桶补零**：先在内存中预建连续时间桶 `Map`，再用 `openKeyCursor` 步进累加，天然消除 `00:45 ~ 01:00` 断流窗口缺失导致的折线图塌陷。
- **十万行以上复杂 OLAP**：将冷数据同步至 **DuckDB-WASM** 或 **SQLite-WASM (OPFS)** 执行向量化 SQL（DuckDB-WASM 原生支持 `FILTER (WHERE ...)`、`approx_count_distinct` 与 `time_bucket`）。

```javascript
// 利用复合索引 ['ts', 'statusCode', 'clientId'] 的 openKeyCursor 免反序列化完成 15m 分桶补零与去重
async function aggregate15mBuckets(db) {
  const originMs = Date.parse('2026-10-01T00:00:00Z');
  const stepMs = 15 * 60 * 1000;
  const buckets = new Map();
  for (let i = 0; i < 6; i += 1) {
    const iso = new Date(originMs + i * stepMs).toISOString();
    buckets.set(iso, { bucket_utc: iso, total_requests: 0, error_5xx: 0, clients: new Set() });
  }

  const tx = db.transaction('api_events', 'readonly');
  const idx = tx.objectStore('api_events').index('by_ts_status_client');
  const range = IDBKeyRange.bound(
    ['2026-10-01T00:00:00Z', 0, ''],
    ['2026-10-01T01:30:00Z', 999, '\uffff'],
    false,
    true
  );

  let cursor = await reqToPromise(idx.openKeyCursor(range));
  while (cursor) {
    const [ts, statusCode, clientId] = cursor.key;
    const slotIso = new Date(Math.floor((Date.parse(ts) - originMs) / stepMs) * stepMs + originMs).toISOString();
    const b = buckets.get(slotIso);
    if (b) {
      b.total_requests += 1;
      if (statusCode >= 500) b.error_5xx += 1;
      b.clients.add(clientId);
    }
    cursor = await continueCursor(cursor);
  }
  return [...buckets.values()].map(b => ({
    bucket_utc: b.bucket_utc,
    total_requests: b.total_requests,
    error_5xx: b.error_5xx,
    unique_clients: b.clients.size,
  }));
}
```

---

## 2. 跨 ObjectStore 事务内关联与自动提交陷阱 {#joins}

跨 ObjectStore 关联时，在单一 `readonly` 事务中同时声明所有参与的 Store（如 `db.transaction(['customers', 'orders'], 'readonly')`）以获得一致快照视图（跨库对照见 [关联与递归 CTE](/matrix/sql-dialects/joins-cte)）。

::: warning 头号高频故障：`TransactionInactiveError` 事务过早自动提交
IndexedDB 事务与宿主事件循环深度绑定——只要当前微任务队列清空且该事务上**没有任何挂起的 `IDBRequest`**，浏览器会**立即自动提交并关闭事务**！
在事务中途执行 `await fetch(...)`、`await new Promise(r => setTimeout(r, 0))` 甚至 `await crypto.subtle.digest(...)`，都会导致后续 `store.get()` / `store.put()` 抛出 `TransactionInactiveError`。**网络请求、加密哈希与异步预计算必须在开启 `db.transaction(...)` 之前全部完成！**
:::

---

## 3. 同事务横向关联与分组 Top-N（Lateral Top-N） {#window}

利用倒序复合索引 `['customer_id', 'status', 'amount']` 配合 `openCursor(range, 'prev')`，在单一 `readonly` 事务中对每位 VIP 客户仅步进读取金额最高的前 2 笔订单即停，避免把该客户的全部历史订单拉入内存排序（跨库对照见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)）：

```javascript
// 单一 readonly 事务同时锁定 ['customers', 'orders']，对每位 VIP 客户利用倒序复合索引只读前 2 笔高额订单
async function top2OrdersPerVipCustomer(db) {
  const tx = db.transaction(['customers', 'orders'], 'readonly');
  const custIdx = tx.objectStore('customers').index('by_tier');
  const orderIdx = tx.objectStore('orders').index('by_customer_status_amount');

  const vips = await reqToPromise(custIdx.getAll(IDBKeyRange.only('vip')));
  const results = [];
  for (const c of vips) {
    const range = IDBKeyRange.bound([c.customer_id, 'PAID', 0], [c.customer_id, 'PAID', Number.MAX_SAFE_INTEGER]);
    let cur = await reqToPromise(orderIdx.openCursor(range, 'prev'));
    let rank = 0;
    while (cur && rank < 2) {
      rank += 1;
      results.push({
        customer_id: c.customer_id,
        customer_name: c.name,
        rank,
        order_id: cur.value.order_id,
        amount: cur.value.amount,
      });
      cur = await continueCursor(cur);
    }
  }
  return results;
}
```

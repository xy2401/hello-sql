# 分桶、关联与 Top-N

本章使用 [采集案例](../sample-data-ops) 的请求、客户和订单数据。`reqToPromise` 和 `continueCursor` 的定义见 [辅助函数](./#helpers)。

## 1. 键游标聚合、去重与 15 分钟分桶补零 {#aggregation}

仅统计一个区间内的索引项数量时，使用 `index.count(range)`。要对每个时间段分别计算请求数、服务错误数和不同客户端数，可以在 `['ts', 'status_code', 'client_id']` 索引上使用 [openKeyCursor()](https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/openKeyCursor)。这样能直接从索引键获取三个字段，避免读取每条完整记录。

下例先建立六个时间窗口，再把每次请求计入对应窗口。从 00:45 到 01:00 没有请求，依然会返回一行 0。示例时间字段都使用固定格式的 UTC 字符串。上下界采用单元素数组，恰好落在 01:30 的复合键排在上界之后。

```javascript
// 利用复合索引 ['ts', 'status_code', 'client_id'] 完成 15 分钟分桶补零与去重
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
    ['2026-10-01T00:00:00Z'],
    ['2026-10-01T01:30:00Z'],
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
      if (statusCode >= 500 && statusCode < 600) b.error_5xx += 1;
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

可以和 [SQL 区间分桶](/matrix/sql-dialects/aggregation) 对照。需要频繁对文件做多维分析时，可另读 [DuckDB-Wasm](/products/wasm/duckdb)。

## 2. 跨仓库事务与关联 {#joins}

在同一个 `readonly` 事务里声明 `customers` 和 `orders`，使两次查询使用同一事务视图。浏览器只负责按键读取，由 JavaScript 把两组结果拼起来。参考 [关联查询](/matrix/sql-dialects/joins-cte)。

在事务中间等待与 IndexedDB 无关的网络请求或计时器时，事务可能自动提交。应把远程数据准备放在开启事务之前。示例只等待当前事务的请求结果。

## 3. 每位客户金额最高的两笔订单 {#window}

在复合索引 `['customer_id', 'status', 'amount']` 中限定客户和支付状态。以 `'prev'` 倒序读取非负金额的已支付订单，读满两笔便停止。历史案例中，客户 `CUST-01` 的两笔订单金额依次为 760、520。另见 [窗口函数与分组 Top-N](/matrix/sql-dialects/window-topn)。

```javascript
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
      if (rank === 2) break;
      cur = await continueCursor(cur);
    }
  }
  return results;
}
```

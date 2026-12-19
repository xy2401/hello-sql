# 常用查询与游标分页

下面的例子使用 [采集库的订单和商品索引](../sample-data-ops)。`reqToPromise`、`continueCursor` 的定义见 [辅助函数](./#helpers)。

## 1. 合法键、空值与复合键游标分页 {#pagination}

[W3C 键顺序](https://www.w3.org/TR/IndexedDB-3/#key-construct) 从小到大依次为数字、日期、字符串、二进制值、数组。相同数值的数字 `1` 和字符串 `'1'` 属于不同键。

- `null`、`undefined` 和布尔值不能用作有效键。显式调用 `IDBKeyRange.only(true)` 会抛出 `DataError`。普通二级索引的字段缺失或值无效时，该记录可以保留在仓库中，但没有对应索引项。空字符串是有效键。
- 需要按布尔标志筛选时，可显式保存 `0` 或 `1` 作为索引字段。查询没有优惠码的用户，可以维护一个单独的 `hasCoupon` 字段。
- 使用复合索引 `['status', 'created_at', 'order_id']` 倒序翻页时，用上一页末尾的完整键作为开区间上限。订单编号用于区分时间戳相同的记录。见 [跨库游标分页](/matrix/sql-dialects/pagination)。

```javascript
// 建库 onupgradeneeded 阶段：定义复合索引 [status, created_at, order_id]
// store.createIndex('by_status_created_id', ['status', 'created_at', 'order_id'], { unique: true });

// 查询下一页：status = 'PAID' 且排在上一页末尾 ('2026-10-01T00:50:00Z', 'ORD-0009') 之前的 4 条记录
async function fetchNextOrdersPage(db) {
  const tx = db.transaction('orders', 'readonly');
  const index = tx.objectStore('orders').index('by_status_created_id');
  const range = IDBKeyRange.bound(
    ['PAID', '2026-10-01T00:00:00Z', ''],
    ['PAID', '2026-10-01T00:50:00Z', 'ORD-0009'],
    false,
    true // upperOpen = true：严格排除上一页最后一条锚点
  );

  const page = [];
  let cursor = await reqToPromise(index.openCursor(range, 'prev'));
  while (cursor && page.length < 4) {
    page.push(cursor.value);
    if (page.length === 4) break;
    cursor = await continueCursor(cursor);
  }
  return page;
}
```

## 2. `multiEntry` 数组索引与嵌套对象过滤 {#json}

在升级事务中用 `store.createIndex('by_tag', 'tags', { multiEntry: true })` 为每个有效标签创建索引项。复合键路径不能与 `multiEntry: true` 一起使用，详见 [createIndex()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex)。

下例先按标签找到订单，再用一次 `some()` 确认同一件商品同时满足数量和单价条件。分别判断两次可能误选 `ORD-0004` 这样由不同商品满足两个条件的订单。另见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)。

```javascript
// 按标签索引收窄候选订单，再在内存中精确校验同一明细项多条件
async function findVipBulkOrders(db) {
  const tx = db.transaction('orders', 'readonly');
  const tagIdx = tx.objectStore('orders').index('by_tag');
  const matched = [];
  let cursor = await reqToPromise(tagIdx.openCursor(IDBKeyRange.only('vip')));
  while (cursor) {
    const doc = cursor.value;
    if (Array.isArray(doc.items) && doc.items.some(it => it.qty >= 2 && it.unit_price >= 200)) {
      matched.push(doc);
    }
    cursor = await continueCursor(cursor);
  }
  return matched;
}
```

## 3. 标题前缀检索 {#text}

字符串按 UTF-16 码元排序。写入商品时将小写标题保存到 `title_lower` 字段，查询时执行相同的转换。用 `lowerBound(prefix)` 从前缀位置开始，遇到首个不匹配的键就结束。这样也能覆盖以 `prefix + '\uffff'` 开头且后面还有其他字符的键。

```javascript
async function searchByPrefix(db, rawPrefix, limit = 10) {
  const prefix = rawPrefix.toLowerCase();
  const tx = db.transaction('products', 'readonly');
  const idx = tx.objectStore('products').index('by_title_lower');
  const rows = [];
  let cursor = await reqToPromise(idx.openCursor(IDBKeyRange.lowerBound(prefix)));
  while (cursor && rows.length < limit && cursor.key.startsWith(prefix)) {
    rows.push(cursor.value);
    if (rows.length === limit) break;
    cursor = await continueCursor(cursor);
  }
  return rows;
}
```

这里假定索引键均为字符串。要按任意词语检索正文，可另看 [文本检索方案](/matrix/sql-dialects/text-search) 与 [SQLite WASM](/products/wasm/sqlite)。

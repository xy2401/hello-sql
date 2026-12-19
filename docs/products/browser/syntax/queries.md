# 常用查询与游标分页

本页聚焦浏览器端 IndexedDB（及 WASM SQL 引擎对比）**只读查询（R）**的核心模式，涵盖 W3C 合法键类型红线、复合键游标深分页、`multiEntry` 数组索引以及左前缀/全文检索。变更与 OPFS 写入见 [事务写入、幂等与 OPFS](./writes)，免反序列化聚合与跨 Store 关联见 [免反序列化分桶、关联与 Top-N](./analytics)。

## 1. 合法键类型、空值红线与复合键游标分页 {#pagination}

IndexedDB 对可编入主键或二级索引的键类型有严格的 W3C 规范限制，跨类型比较顺序固定为：**`number` < `Date` < `string` < `binary (ArrayBuffer/TypedArray)` < `Array`**（跨库对照见 [筛选、空值与游标分页](/matrix/sql-dialects/pagination)）：

- **`null` / `undefined` 作索引键（抛 `DataError`）**：创建索引时属性为 `null` 或 `undefined` 的对象会**静默跳过不入该二级索引**（与 SQLite-WASM / PGlite / DuckDB-WASM 支持标准 SQL `IS NULL` / `IS NOT DISTINCT FROM` 截然不同）；IndexedDB 无法直接通过二级索引查 `WHERE coupon == null`，需写入哨兵串（如 `'__NONE__'`）或走主键游标过滤。
- **`boolean`（`true`/`false`）作索引键（抛 `DataError`）**：`IDBKeyRange.only(true)` 直接报错！布尔标志列若需建 IndexedDB 索引（如 `[isPaid, createdAt]`），必须存为 `0` / `1` 数字或 `'PAID'` 字符串（WASM SQL 引擎则原生支持 `BOOLEAN` 列与索引）。
- **大小写与排序规则**：字符串严格按 UTF-16 码元二进制序（区分大小写），不像 SQLite `COLLATE NOCASE`、PGlite Collation 或 DuckDB `ILIKE`；不区分大小写前缀搜索需冗余小写归一化列 `title_lower` 并建索引。
- **偏移分页 vs 游标深分页**：`cursor.advance(offset)` 仍需底层逐键步进跳过前 `N` 条；深翻页务必建复合数组索引 `['status', 'createdAt', 'orderId']` 并传入开区间边界 `IDBKeyRange.bound(..., false, true)`：

```javascript
// 建库 onupgradeneeded 阶段：定义复合索引 [status, createdAt, orderId]
// store.createIndex('by_status_created_id', ['status', 'createdAt', 'orderId'], { unique: true });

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
    cursor = await continueCursor(cursor);
  }
  return page;
}
```

---

## 2. `multiEntry` 数组索引与嵌套对象过滤 {#json}

IndexedDB 直接存储结构化克隆 JS 对象，但对数组与嵌套对象数组的索引能力有明确边界（跨库对照见 [JSON 与数组匹配](/matrix/sql-dialects/json-arrays)）：

- **简单标量标签数组检索**：使用 `store.createIndex('by_tag', 'tags', { multiEntry: true })` 为数组每个标量元素建独立索引项。**严禁将 `multiEntry: true` 用于复合数组 `keyPath`**（如 `['status', 'tags']` 会直接抛 `InvalidAccessError`）！多标签交集应用最小基数标签游标驱动内存校验。
- **对象数组同元素多条件匹配**：先按高区分度主索引收窄候选文档，再用 JS **`doc.items.some(it => it.qty >= 2 && it.unit_price >= 200)`** 校验同一明细项，避免把 `items.qty` 与 `items.unit_price` 分拆两个索引求交导致跨明细误命中（如 `ORD-0004`）。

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

---

## 3. 左前缀检索与 SQLite-WASM FTS5 全文检索 {#text}

- **左前缀字符串检索**：利用 Unicode BMP 最大字符 **`'\uffff'`** 构造闭区间上限 `IDBKeyRange.bound(prefix, prefix + '\uffff')`（如需不区分大小写，则对归一化小写索引列 `title_lower` 传入 `prefix.toLowerCase()`）（跨库对照见 [模糊匹配与全文检索](/matrix/sql-dialects/text-search)）。
- **任意子串与全文检索**：IndexedDB 无内置倒排分词索引；客户端需要任意子串或中文/英文全文检索时，建议同步索引至 **SQLite-WASM FTS5**（例如 `tokenize='trigram'`）。

```javascript
// 按小写归一化索引 title_lower 执行不区分大小写的左前缀检索
async function searchByPrefix(db, rawPrefix, limit = 10) {
  const prefix = rawPrefix.toLowerCase();
  const tx = db.transaction('products', 'readonly');
  const idx = tx.objectStore('products').index('by_title_lower');
  const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);

  const rows = [];
  let cursor = await reqToPromise(idx.openCursor(range));
  while (cursor && rows.length < limit) {
    rows.push(cursor.value);
    cursor = await continueCursor(cursor);
  }
  return rows;
}
```

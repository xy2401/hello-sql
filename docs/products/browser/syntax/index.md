# Browser Database（IndexedDB / OPFS / WASM 数据库）常用查询语法与避坑手册

浏览器原生存储（**IndexedDB 2.0/3.0** 与 **Origin Private File System (OPFS)**）以及构建于其上的 WebAssembly 数据库引擎（**SQLite-WASM**、**PGlite**、**DuckDB-WASM**、**SurrealDB-WASM**）构成了现代 Local-First 应用的客户端持久层。与服务端数据库不同，IndexedDB 没有查询优化器或服务端聚合算子，一切过滤、分页、分桶与关联都依赖**键序编码（Key Ordering）**、**游标步进（`IDBCursor`）**与**微任务事务生命周期控制**。

本手册按 5 大高频工程维度整理浏览器数据库的查询范式、W3C 规范边界与性能剖析方法，配套无头 Chrome 158 真实采集结果见[示例数据操作](../sample-data-ops)，在线交互运行见 [🧪 实验台](/playground/indexeddb)。

---

## 1. 筛选、合法键类型与复合键游标分页 {#pagination}

### W3C 合法键类型与空值红线

IndexedDB 对可编入主键或二级索引的键类型有严格的 W3C 规范限制，跨类型比较顺序固定为：**`number` < `Date` < `string` < `binary (ArrayBuffer/TypedArray)` < `Array`**。

| 语义场景 | IndexedDB 原生行为 | SQLite-WASM / PGlite / DuckDB-WASM 对比 | 高频踩坑与规避方案 |
| :--- | :--- | :--- | :--- |
| **`null` / `undefined` 作索引键** | **非合法键（抛 `DataError`）**；创建索引时属性为 `null`/`undefined` 的对象**静默跳过不入该二级索引** | 标准 SQL 三值逻辑（`IS NULL` / `IS NOT DISTINCT FROM` 可入 B-Tree） | IndexedDB 无法通过二级索引直接查 `WHERE coupon == null`；需写入哨兵串（如 `'__NONE__'`）或走主键游标过滤 |
| **`boolean`（`true`/`false`）作索引键** | **非合法键（抛 `DataError`）**！`IDBKeyRange.only(true)` 直接报错 | 原生支持 `BOOLEAN` 列与索引 | 布尔标志列若需建 IndexedDB 索引（如 `[isPaid, createdAt]`），必须存为 `0` / `1` 数字或 `'PAID'` 字符串 |
| **大小写与排序规则** | 字符串严格按 UTF-16 码元二进制序（区分大小写） | SQLite `COLLATE NOCASE` / PG Collation / DuckDB `ILIKE` | 不区分大小写前缀搜索需冗余小写归一化列 `title_lower` 并建索引 |
| **偏移分页 vs 游标深分页** | `cursor.advance(offset)` 仍需底层逐键步进跳过前 `N` 条 | `LIMIT 20 OFFSET 40` 或 SQL 行值游标 `(ts, id) < (?, ?)` | 深翻页务必建复合数组索引 `['status', 'createdAt', 'orderId']` 并传开区间边界 `IDBKeyRange.bound(...)` |

### 复合键索引范围与深分页游标标准写法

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

## 2. 免反序列化键游标聚合、去重与时间分桶补零 {#aggregation}

IndexedDB 没有内置 `GROUP BY`、`COUNT(*) FILTER` 或 `HyperLogLog`。若直接调用 `store.getAll()` 拉出数万个大对象再在 JS 中统计，结构化克隆反序列化（Structured Clone Deserialization）会严重阻塞主线程或 Worker。

| 统计模式 | 浏览器原生最优写法 | 关键优势与适用上限 |
| :--- | :--- | :--- |
| **精确区间计数** | `index.count(IDBKeyRange.bound(...))` | 在底层 LevelDB / SQLite 存储层直接计数，**零 JS 对象反序列化** |
| **仅基于索引列分组/去重** | **`index.openKeyCursor(range)`** 扫描复合索引键 `[bucket15m, statusCode, clientId]` | 只传回轻量索引键元组 `cursor.key`，不读取完整文档体（覆盖索引思想） |
| **15 分钟连续分桶补零** | 先用 `Array.from({ length: 6 })` 预建连续桶 `Map`，再用 `openKeyCursor` 累加 | 天然消除 `00:45 ~ 01:00` 断流窗口缺失导致的折线图塌陷 |
| **十万行以上复杂 OLAP** | 将冷数据同步至 **DuckDB-WASM** 或 **SQLite-WASM (OPFS)** 执行向量化 SQL | DuckDB-WASM 原生支持 `FILTER (WHERE ...)`、`approx_count_distinct` 与 `time_bucket` |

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

## 3. 跨 ObjectStore 事务内关联、分组 Top-N 与自动提交陷阱 {#joins-window}

### 头号高频故障：`TransactionInactiveError` 事务过早自动提交

> **红线警告**：IndexedDB 事务与宿主事件循环深度绑定——只要当前微任务队列清空且该事务上**没有任何挂起的 `IDBRequest`**，浏览器会**立即自动提交并关闭事务**！
> 在事务中途执行 `await fetch(...)`、`await new Promise(r => setTimeout(r, 0))` 甚至 `await crypto.subtle.digest(...)`，都会导致后续 `store.get()` / `store.put()` 抛出 `TransactionInactiveError`。**网络请求、加密哈希与异步预计算必须在开启 `db.transaction(...)` 之前全部完成！**

### 同事务横向关联（Lateral Top-N）模式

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

---

## 4. `multiEntry` 数组索引、幂等写入（`put` vs `add`）与 OPFS 持久化 {#json-upsert-fts}

### 数组索引、对象数组同元素匹配与前缀检索

| 需求场景 | IndexedDB / OPFS 惯用写法 | 规范限制与踩坑红线 |
| :--- | :--- | :--- |
| **简单标量标签数组检索** | `store.createIndex('by_tag', 'tags', { multiEntry: true })` | **`multiEntry: true` 严禁用于复合数组 `keyPath`**（如 `['status', 'tags']` 会直接抛 `InvalidAccessError`）！多标签交集用最小基数标签游标驱动内存校验 |
| **对象数组同元素多条件匹配** | 先按高区分度主索引收窄候选文档，再用 JS `doc.items.some(it => it.qty >= 2 && it.unit_price >= 200)` | 避免把 `items.qty` 与 `items.unit_price` 分拆两个索引求并/交导致跨明细误命中（如 `ORD-0004`） |
| **幂等写入 vs 严格唯一防重** | 覆盖 Upsert 用 **`store.put(doc)`**；严格幂等首插防重用 **`store.add(doc)`**（冲突触发 `ConstraintError`） | 在 `readwrite` 事务内对 `add()` 的 `request.onerror` 若不调用 **`event.preventDefault()`**，即使捕获了错误也会连带导致整个外层 `IDBTransaction` 被强制 `abort` 回滚！ |
| **左前缀字符串检索** | `IDBKeyRange.bound(prefix, prefix + '\uffff')` | 利用 Unicode BMP 最大字符 `'\uffff'` 构造闭区间上限；任意子串或全文检索建议配合 SQLite-WASM FTS5（`tokenize='trigram'`） |
| **OPFS 高吞吐同步读写** | Web Worker 内 `(await root.getFileHandle(name, { create: true })).createSyncAccessHandle()` | **`createSyncAccessHandle()` 仅在 Dedicated Web Worker 中可用**（主线程调用未定义或报错），且同一文件同一时刻仅允许持有 1 个独占同步句柄（用毕必调 `handle.close()`） |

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

## 5. 浏览器存储剖析、配额诊断与跨源隔离红线 {#explain}

IndexedDB 没有 `EXPLAIN ANALYZE` 关键字，生产排查前端卡顿、存储驱逐（Eviction）与 WASM 降级需围绕以下四组核心指标：

| 诊断目标 | 标准 Web API / 剖析手段 | 核心关注指标与生产红线 |
| :--- | :--- | :--- |
| **游标扫描效率剖析** | 封装 `openCursor` / `openKeyCursor` 计数器 + `performance.now()` | **`keysExamined`（步进键数）vs `recordsReturned`（命中返回数）**；若比值悬殊说明复合索引列顺序未对齐过滤谓词，或误用了 `getAll()` 全量反序列化 |
| **同源配额与持久化豁免** | `await navigator.storage.estimate()` 与 `await navigator.storage.persisted()` | `usage` / `quota` 及 `usageDetails`；未获 `persisted() === true` 时浏览器在磁盘吃紧时按 LRU **整站清空（Best-Effort Eviction）** 整个 Origin 的 IndexedDB 与 OPFS |
| **多标签页版本升级死锁** | 监听 `db.onversionchange = () => db.close()` 与 `openReq.onblocked` | 旧标签页若未在 `onversionchange` 中主动 `db.close()`，新标签页触发 `upgradeneeded` 会永久卡在 `blocked` 状态 |
| **WASM 多线程 / OPFS 环境检查** | `window.isSecureContext` 与 `window.crossOriginIsolated` | OPFS 要求安全上下文（HTTPS 或 `127.0.0.1` / `localhost`）；若 SQLite-WASM / DuckDB-WASM 使用 `SharedArrayBuffer` 跨 Worker 共享内存，服务端必须下发 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp` |

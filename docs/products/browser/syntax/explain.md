# 浏览器存储剖析、配额诊断与跨源隔离

IndexedDB 没有 `EXPLAIN ANALYZE` 关键字，生产排查前端卡顿、存储驱逐（Eviction）、多标签页升级死锁与 WASM 降级需围绕**游标扫描计数、Worker OPFS 耗时、StorageManager 配额与跨源隔离状态**四组指标。跨库对照见 [执行计划与调优红线](/matrix/sql-dialects/explain)，无头 Chrome 158 实测指标见 [Browser Database 示例数据操作](../sample-data-ops)，在线实验见 [🧪 IndexedDB 实验台](/playground/indexeddb)。

## 1. 四大诊断指标与生产红线 {#explain}

- **游标扫描效率剖析（`keysExamined` vs `recordsReturned`）**：封装 `openCursor` / `openKeyCursor` 步进计数器配合 `performance.now()`，对比**`keysExamined`（步进键数）与 `recordsReturned`（命中返回数）**；若比值悬殊，说明复合索引列顺序未对齐过滤谓词，或误用了 `getAll()` 全量结构化克隆反序列化。对于 OPFS，可在 Dedicated Web Worker 中用 `performance.now()` 单独度量 `accessHandle.read()` / `write()` / `flush()` 的磁盘 I/O 耗时。
- **同源配额与持久化豁免（`StorageManager`）**：通过 `await navigator.storage.estimate()` 核查 `usage`、`quota` 与 `usageDetails`，并用 `await navigator.storage.persisted()` 检查持久化豁免状态——未获 `persisted() === true` 时，浏览器在磁盘吃紧时会按 LRU **整站清空（Best-Effort Eviction）**整个 Origin 的 IndexedDB 与 OPFS！
- **多标签页版本升级死锁**：所有打开的数据库连接都必须监听 **`db.onversionchange = () => db.close()`**，并在新版本建库时处理 **`openReq.onblocked`**；旧标签页若未主动关闭连接，新标签页触发 `upgradeneeded` 会永久卡在 `blocked` 状态。
- **WASM 多线程 / OPFS 环境检查**：核验 `window.isSecureContext` 与 `window.crossOriginIsolated`——OPFS 要求安全上下文（HTTPS 或 `127.0.0.1` / `localhost`）；若 SQLite-WASM / DuckDB-WASM 使用 `SharedArrayBuffer` 跨 Worker 共享内存，服务端必须下发 **`Cross-Origin-Opener-Policy: same-origin`** 与 **`Cross-Origin-Embedder-Policy: require-corp`** 响应头。

```javascript
// 1. 游标扫描效率剖析辅助：统计 keysExamined、recordsReturned 与耗时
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

// 2. 存储配额、持久化状态与跨源隔离环境自检
async function inspectBrowserStorageEnv() {
  const estimate = await navigator.storage.estimate();
  const persisted = await navigator.storage.persisted();
  return {
    usageBytes: estimate.usage,
    quotaBytes: estimate.quota,
    persisted,
    isSecureContext: globalThis.isSecureContext,
    crossOriginIsolated: globalThis.crossOriginIsolated,
  };
}
```

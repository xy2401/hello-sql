# OPFS 与同步访问句柄

## 版本定位

**覆盖时期**　[MDN 兼容性记录](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createSyncAccessHandle) 将 2023 年 3 月列为 `createSyncAccessHandle()` 在主流浏览器中普遍可用的时间点。具体应用仍须检查目标浏览器和运行环境。

## 核心变化

网页可以用 `navigator.storage.getDirectory()` 打开当前来源的 OPFS 根目录。在专用 Worker 中，可以进一步通过 `FileSystemFileHandle.createSyncAccessHandle()` 异步获得句柄，随后同步读取、写入和刷新文件。

这让 SQLite 等依赖同步文件接口的引擎可以在 Worker 中管理本地数据库。本站的 [SQLite WASM 工作台](/playground/sqlite) 使用 SQLite 提供的 `opfs-sahpool` 文件系统，运行时先取得一组文件句柄，再供数据库操作使用。

## 兼容与迁移

- 默认的读写句柄需要排他访问。同一数据库若已在另一标签页打开，先核实占用情况。
- 从内存工作区迁移时，先导出数据库文件并保留原件。在新的持久工作区导入，重新打开后用关键表的行数与样本记录核对结果。
- 从其他持久化方式迁移时，使用对应引擎的导出与导入接口。切换到 OPFS 不会自动搬移其他工作区的数据。

## 版本确认

在安全上下文的专用 Worker 中检查接口是否存在，并记录实际使用的浏览器版本。

```js
console.log({
  secure: self.isSecureContext,
  opfs: typeof navigator.storage?.getDirectory === 'function',
  syncHandle: typeof self.FileSystemFileHandle?.prototype.createSyncAccessHandle === 'function'
});
```

三项均为 `true` 只代表接口可见。接着做一次 [OPFS 文件检查](../opfs#OPFS-文件检查)，确认实际读写成功，再检查工作台有没有回退到内存。

## 官方资料

- [WHATWG File System 标准](https://fs.spec.whatwg.org/)
- [SQLite WASM 持久化与同步访问句柄池](https://sqlite.org/wasm/doc/trunk/persistence.md)

原资料核对日期：2026-08-27。

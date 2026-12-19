# OPFS 与存储配额

OPFS 是浏览器为当前来源提供的私有文件系统。协议、主机或端口不同，访问的存储空间也会改变。本站的 [SQLite WASM](./sqlite) 可以把数据库文件放进 OPFS，DuckDB-Wasm 使用内存工作区，PGlite 和 SurrealDB 的当前配置则使用 IndexedDB 持久化。

## OPFS 文件检查 {#OPFS-文件检查}

在目标网站的开发者工具控制台运行以下代码，查看 OPFS 根目录。这里列出的是文件和目录名称，SQLite 句柄池内部的文件名可能与工作区名称不同。

```js
const root = await navigator.storage.getDirectory();
for await (const [name, handle] of root.entries()) {
  console.log(handle.kind, name);
}
```

要检查同步读写，请在安全上下文的**专用 Worker** 内运行以下 JavaScript。示例创建一个随机命名的临时文件，写入并读回 `hello`，最后关闭句柄并移除这个文件。请勿对 SQLite 管理的文件直接写入。

```js
async function checkOpfs() {
  const root = await navigator.storage.getDirectory();
  const name = `hello-sql-test-${crypto.randomUUID()}.txt`;
  const file = await root.getFileHandle(name, { create: true });
  try {
    const handle = await file.createSyncAccessHandle();
    try {
      const data = new TextEncoder().encode('hello');
      const written = handle.write(data, { at: 0 });
      handle.flush();
      const copy = new Uint8Array(data.length);
      const read = handle.read(copy, { at: 0 });
      return { written, read, text: new TextDecoder().decode(copy.subarray(0, read)) };
    } finally {
      handle.close();
    }
  } finally {
    await root.removeEntry(name);
  }
}

checkOpfs().then(console.log, console.error);
```

正常结果为 `written: 5`、`read: 5`、`text: "hello"`。如果主线程能列出文件，但找不到 `createSyncAccessHandle`，请先确认运行位置。参见 [同步访问句柄兼容性](./version/opfs-syncaccesshandle)。

## 查看存储用量

在页面控制台执行 `await navigator.storage.estimate()`。返回值中的 `usage` 是当前来源已使用空间的估计值，`quota` 是配额估计值，单位都是字节。两者包含同一来源的其他存储，不能直接当作某个数据库文件的大小。

## 需要处理的失败

| 现象 | 优先检查 |
| --- | --- |
| 本地工作区回退到内存 | 确认安全上下文、Worker 支持和浏览器隐私设置，查看工作台警告 |
| 第二个标签页无法打开同一池 | 先保存工作，再关闭另一个持有句柄的标签页，重新启用持久工作区 |
| 写入过程中配额不足 | 查看站点存储用量，先备份，再处理无用数据 |
| 重开工作区时找不到原数据 | 核对来源、工作区名称、隐私窗口和站点数据清理记录 |

本站使用 SQLite 的 `opfs-sahpool`，它可以在未配置 COOP/COEP 响应头的页面工作，同一个池不支持并发实例。具体约束见 [SQLite 官方持久化选项](https://sqlite.org/wasm/doc/trunk/persistence.md)、[MDN 的 OPFS 指南](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) 与 [配额估算说明](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate)。

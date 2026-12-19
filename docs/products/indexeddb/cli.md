# IndexedDB 调用与调试

IndexedDB 提供 JavaScript API。可以直接在网页或 Worker 中调用。下面的例子在开发者工具的控制台运行，使用单独的 `hello-sql-books` 示例库。请在自己的测试页面执行，重复运行会更新示例库中相同 ISBN 的图书。

## 启动本地页面

已有本地开发页面时可以直接打开。也可在包含测试网页的目录中启动本地 HTTP 服务。

```bash
python -m http.server 8000 --bind 127.0.0.1
```

访问 `http://127.0.0.1:8000/`，在该页打开控制台。请确认当前选中的上下文是目标页面，避免把数据写入其他来源。

## 查看存储与配额

```javascript
console.log(location.origin)
if (indexedDB.databases) console.table(await indexedDB.databases())
if (navigator.storage?.estimate) {
  const { usage, quota } = await navigator.storage.estimate()
  console.table({ usage, quota })
}
```

[databases()](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/databases) 列出当前可见的数据库名称与版本。[estimate()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate) 返回来源级空间估算，其中也包括同一来源下其他类型的存储。

## IndexedDB 最小操作

把整段代码粘贴到控制台。首次打开时创建 `books` 仓库和 `by_author` 索引。写入与查询按提交请求的顺序在同一事务中执行。

```javascript
const open = indexedDB.open('hello-sql-books', 1)
open.onupgradeneeded = () => {
  const books = open.result.createObjectStore('books', { keyPath: 'isbn' })
  books.createIndex('by_author', 'author')
}
open.onblocked = () => console.warn('请关闭此库的旧连接')
const db = await new Promise((resolve, reject) => {
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(open.error)
})
db.onversionchange = () => db.close()

try {
  const result = await new Promise((resolve, reject) => {
    const tx = db.transaction('books', 'readwrite')
    const books = tx.objectStore('books')
    books.put({ isbn: '978-1', author: 'Ada', title: 'SQL Fundamentals' })
    const request = books.index('by_author').getAll('Ada')
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
  console.table(result)
} finally {
  db.close()
}
```

初次运行应看到一本 `SQL Fundamentals`。把 `isbn` 改成 `978-4`，`title` 改成 `Query Optimization`，保留同一作者再运行，应查到两本书。只改书名并保持相同主键时，`put()` 会更新原记录。

## 排查读写问题

- 找不到刚写的记录，核对页面来源、数据库名称和主键类型。在存储面板刷新对象仓库，检查 `by_author` 的键路径是否为 `author`。
- 出现 `TransactionInactiveError`，检查事务中途是否等待了网络响应或计时器。先准备数据，再创建事务。
- 写入请求成功后仍然没有数据，检查事务是否因后续错误回滚。示例等到 [事务提交完成](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event) 才读取结果。

需要检查数据库引擎在站点文件系统中的文件时，见 [OPFS 文件检查](/products/wasm/opfs#OPFS-文件检查)。

资料核对日期：2026-08-28。

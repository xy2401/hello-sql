# IndexedDB 核心知识

假设书单要支持三种操作，按 ISBN 找书、查一位作者的全部著作、列出评分最高的几本书。IndexedDB 对应的设计是在同一个 `books` 对象仓库上使用一个主键和两个索引。

## 从查询方式设计键

| 操作 | 键或索引 | 调用方式 |
| --- | --- | --- |
| 查找一本书 | 主键 `isbn` | `books.get('978-1')` |
| 查作者的所有书 | 普通索引 `by_author` | `books.index('by_author').getAll('Ada')` |
| 从高分向低分读取 | 普通索引 `by_rating` | `books.index('by_rating').openCursor(null, 'prev')` |

主键唯一标识仓库中的记录。索引把其他字段映射到主键。作者可以对应多本书，因此 `by_author` 允许重复键。向仓库写入新值时，浏览器会维护对应的索引。读取对象后在内存中修改属性，还需要调用 `put()` 将修改写回。

## 请求与事务

[打开连接](./cli#indexeddb-最小操作) 后，调用 `db.transaction('books', 'readonly')` 开始读取。一次事务可以访问创建时声明的一个或多个对象仓库。要一起修改书目与借阅记录，可以在两者所属的同一个数据库中创建 `readwrite` 事务，把两个仓库列入作用域。

1. 调用 `get()` 或 `put()` 会返回 `IDBRequest`。收到 `success` 事件后可读取该请求的 `result`。
2. 后续请求仍有可能失败。未处理的请求错误默认会中止事务，回滚已排队执行的写入。
3. 整批写入以事务的 `complete` 或 `abort` 事件为准。先处理网络请求，再开启短事务，减少等待期间发生自动提交的机会。

详见 [MDN 事务生命周期](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction) 与 [事务写入示例](./syntax/writes)。

## 新增索引与版本升级

[总览](./) 中的工作台已准备好两个索引。[调用与调试](./cli) 的独立示例库只建立了作者索引。要给这个版本为 1 的示例库添加评分索引，先关闭旧连接，再在同一来源的控制台运行以下代码。

```javascript
const upgrade = indexedDB.open('hello-sql-books', 2)
upgrade.onblocked = () => console.warn('请关闭其他标签页的示例库连接')
upgrade.onupgradeneeded = event => {
  if (event.oldVersion === 0) {
    const books = upgrade.result.createObjectStore('books', { keyPath: 'isbn' })
    books.createIndex('by_author', 'author')
  }
  if (event.oldVersion < 2) {
    const books = upgrade.transaction.objectStore('books')
    books.createIndex('by_rating', 'rating')
  }
}
upgrade.onsuccess = () => {
  const db = upgrade.result
  console.log(db.version, [...db.transaction('books').objectStore('books').indexNames])
  db.close()
}
upgrade.onerror = () => console.error(upgrade.error)
```

成功后可以看到版本号 `2` 和两个索引名。旧记录如果没有 `rating` 字段，就不会出现在评分索引中。再次打开这个库时传入版本号 `2` 或省略版本号。详见 [W3C 升级事务](https://www.w3.org/TR/IndexedDB-3/#upgrade-transaction) 和 [多标签页诊断](./syntax/explain#explain)。

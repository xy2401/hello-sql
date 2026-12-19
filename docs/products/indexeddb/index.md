# IndexedDB 总览

IndexedDB 是浏览器原生的对象数据库。用 JavaScript 就能按主键读写对象，也能按作者、时间等字段建立索引。本站的 [IndexedDB 工作台](/playground/indexeddb) 在 Worker 中直接调用这些 API。

第一次学习 IndexedDB 时，可以先看 [环境准备](./install)，再打开 [调用与调试](./cli)，从空库建立第一条索引。熟悉 API 后，可进入 [常用查询语法](./syntax/) 或查看 [采集案例](./sample-data-ops)。

## 实验入口与范围

工作台适合练习本地对象读写、索引和事务。数据只保存在当前浏览器中，不适合直接在多台设备之间共享。需要跨设备同步时，参见[本地优先与同步](./local-first)。

### 按作者查书

打开 [按作者索引找书](/playground/indexeddb?example=author-books)，点击「运行」。示例中的 `books` 仓库以 `isbn` 为主键，`by_author` 索引允许多本书共用一个作者名。

| 书名（title） | 评分（rating） |
| --- | --- |
| SQL Fundamentals | 4.8 |
| Query Optimization | 4.7 |

把 `Ada` 改为 `Lin` 再运行。使用初始数据时，结果只剩《Database Internals》，评分为 4.9。

## 用原生 API 复现

预置示例用工作台提供的 `helpers.getByIndex` 查书。也可以在同一编辑器里运行下面这段代码，直接操作已经打开的数据库连接 `db`。

```js
const books = await new Promise((resolve, reject) => {
  const tx = db.transaction('books', 'readonly');
  const store = tx.objectStore('books');
  const request = store.index('by_author').getAll('Ada');
  tx.oncomplete = () => resolve(request.result);
  tx.onabort = () => reject(tx.error);
});

return books.map(({ title, rating }) => ({ title, rating }))
  .sort((a, b) => b.rating - a.rating);
```

[索引的 getAll 方法](https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/getAll) 取回所有作者为 Ada 的记录。评分顺序由最后一行的 `sort` 决定。改用 `get('Ada')` 只会得到首条匹配记录，返回值也会从数组变成单个对象。

## 核心对象

| 对象 | 在示例中负责什么 |
| --- | --- |
| `IDBDatabase` | `db` 持有数据库连接，升级版本时可以创建仓库和索引 |
| `IDBTransaction` | `tx` 限定可访问的仓库与读写模式，结束后需新建事务 |
| `IDBObjectStore` | `books` 按主键 `isbn` 保存图书对象 |
| `IDBIndex` | `by_author` 按 `author` 字段查找主键对应的记录 |
| `IDBRequest` | `request` 提供本次查询的结果或错误 |

写入多条数据时，一次请求成功后，后续请求仍可能让同一事务回滚。需要确认整批提交时，请等待事务的 [complete 事件](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event)。

## 保存与调试

本站临时模式会在初始化时重建临时 IndexedDB 数据库。持久模式按工作区名称打开本地库。可以用 [浏览器开发者工具](./cli) 检查仓库和索引，再练习 [游标分页](./syntax/queries) 或 [事务写入](./syntax/writes)。

更多内容见 [核心知识](./core-concepts) 和 [版本演进](./version/)。要在浏览器中执行 SQL，可另读 [\*-WASM 手册](/products/wasm/)。

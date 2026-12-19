# IndexedDB 安装与切换

IndexedDB 由浏览器提供。使用现有浏览器打开网页，就可以通过 `globalThis.indexedDB` 访问当前站点的本地数据库。入门只需一个支持 IndexedDB 的浏览器和一个测试页面。

## 推荐方式

在本站 [按作者索引找书](/playground/indexeddb?example=author-books) 中点「运行」，先核对作者 Ada 的两条结果。工作台会准备好 `books` 对象仓库、主键和索引。想从空库开始，可按 [调用与调试](./cli) 在自己的测试页面创建示例库。

## 浏览器准备

选择普通窗口，在 HTTPS 站点或本机 `localhost` 页面打开开发者工具。协议、主机或端口发生变化都会改变来源。例如 `http://localhost:8000` 与 `http://127.0.0.1:8000` 使用不同的存储空间。隐私窗口或嵌入的第三方页面也可能受到额外的存储限制。

## 能力检查

在开发者工具控制台运行以下代码，查看当前来源、IndexedDB 入口以及可选的存储管理接口。

```javascript
console.table({
  origin: location.origin,
  indexedDB: 'indexedDB' in globalThis,
  canList: typeof globalThis.indexedDB?.databases === 'function',
  canEstimate: typeof navigator.storage?.estimate === 'function'
})
```

`indexedDB` 为 `true` 只说明存在接口。实际读写还要看当前页面的访问权限与存储配额。列出数据库和估算空间是辅助功能，缺少它们时仍可尝试打开指定名称的数据库。

## 版本切换

[规范版本](./version/) 说明 API 的定义。实际可用方法取决于浏览器及其版本。`indexedDB.open('hello-sql-books', 2)` 中的 `2` 是应用给本地数据库设置的版本号。版本号增大时浏览器通过 `upgradeneeded` 事件让应用迁移结构。用较低版本号打开已有的高版本数据库会触发 `VersionError`。

## Docker

IndexedDB 在浏览器的站点存储环境中运行，没有独立的数据库服务、监听端口或 Docker 镜像。这里的 [示例数据](./sample-data-ops) 来自浏览器采集。

## 安装验证

在完成 [最小操作](./cli#indexeddb-最小操作) 后，刷新同一来源的页面。在开发者工具的存储面板中打开 `hello-sql-books`，核对 `books` 仓库的主键、`by_author` 索引和 `978-1` 记录。若浏览器支持列出数据库，也可在控制台检查库名和版本。

```javascript
if (typeof indexedDB.databases === 'function') {
  const databases = await indexedDB.databases()
  console.table(databases.filter(item => item.name === 'hello-sql-books'))
}
```

## 升级、卸载与冲突

升级前先保存重要数据。其他标签页长期持有旧连接时，打开请求会收到 `blocked` 事件。旧版本应用可以在 `versionchange` 事件中关闭连接并提示刷新页面。清除站点数据会影响该站点的所有本地数据库，请先核对要操作的来源与库名。

## 官方资料

- [W3C Indexed Database API](https://www.w3.org/TR/IndexedDB/)
- [MDN 使用 IndexedDB](https://developer.mozilla.org/zh-CN/docs/Web/API/IndexedDB_API/Using_IndexedDB)
- [MDN 存储配额与回收](https://developer.mozilla.org/zh-CN/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

资料核对日期：2026-08-27。

# IndexedDB 3.0 规范草案

## 版本定位

标准状态为 W3C 工作草案。最新文本见 [Indexed Database API 3.0](https://www.w3.org/TR/IndexedDB-3/)。各浏览器可能在不同时间实现其中的特性。

## 核心变化

- `IDBTransaction.commit()` 可主动开始提交。常规事务在请求完成且没有新增请求后会自动提交。调用 `commit()` 后需要等待事务完成事件，不能再向它添加请求。
- 创建事务时可使用 `durability` 提示浏览器如何权衡写入性能和持久性。它与站点存储配额、是否允许浏览器回收数据属于不同问题。
- `getAllRecords()` 可以按范围和方向读取一批记录，返回键、主键和值。用索引批量读取时可以区分索引键和仓库主键。

## 兼容与迁移

升级已有查询时，先对照相同键范围下的返回顺序与条数。缺少 `getAllRecords()` 的浏览器可用 `openCursor()` 读取 `cursor.key`、`cursor.primaryKey` 和 `cursor.value`。不需要修改数据库版本号就能使用浏览器已经提供的新方法。

## 版本确认

在目标环境检查对应接口。还应使用少量数据覆盖空结果、重复索引键、倒序遍历和事务失败等情况。

```javascript
console.table({
  commit: typeof globalThis.IDBTransaction?.prototype.commit === 'function',
  durability: 'durability' in (globalThis.IDBTransaction?.prototype ?? {}),
  storeRecords: typeof globalThis.IDBObjectStore?.prototype.getAllRecords === 'function',
  indexRecords: typeof globalThis.IDBIndex?.prototype.getAllRecords === 'function'
})
```

## 官方资料

- [W3C 3.0 工作草案](https://www.w3.org/TR/IndexedDB-3/)
- [MDN IDBTransaction](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction)

资料核对日期：2026-08-27。

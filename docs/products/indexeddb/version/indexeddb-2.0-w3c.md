# IndexedDB 2.0 W3C 推荐标准

## 版本定位

发布时间为 2018 年 1 月 30 日。W3C 在 [Indexed Database API 2.0](https://www.w3.org/TR/IndexedDB-2/) 中规定了对象仓库、索引、游标和事务等接口。

## 核心变化

- 可以通过 `getAll()` 批量取得记录，或使用 `getAllKeys()` 只读取主键。结果集较大时可以设置数量上限。
- 支持二进制键。索引顺序取决于键类型和键值，字符串形式的标识符与二进制标识符会分开排序。
- 在数据库升级事务中可修改仓库或索引名称。改名后也要同步更新应用引用的名称。

## 兼容与迁移

把沿游标遍历的查询改为批量读取前，先比较相同键范围下的结果顺序和数量。需要逐条过滤、提前停止或按条更新时，继续使用游标。更改已有主键的类型时，先用测试数据确认旧键和新键的查询是否都能找到预期记录。

## 版本确认

在浏览器控制台检查应用实际依赖的接口。对未提供批量读取的环境，可以通过 [游标读取](../syntax/queries) 逐条获取记录。

```javascript
console.table({
  getAll: typeof globalThis.IDBObjectStore?.prototype.getAll === 'function',
  getAllKeys: typeof globalThis.IDBIndex?.prototype.getAllKeys === 'function'
})
```

## 官方资料

- [W3C 2.0 推荐标准](https://www.w3.org/TR/2018/REC-IndexedDB-2-20180130/)
- [MDN IDBIndex.getAll](https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/getAll)

资料核对日期：2026-08-27。

# IndexedDB 常用查询语法

在 IndexedDB 中，先根据访问方式选择对象仓库或索引，再用 `IDBKeyRange` 限定键范围。需要聚合或跨仓库查询时，可以在 JavaScript 中处理返回的键和记录。

## 手册章节

<div class="path-grid">
  <article class="path-card"><a href="./queries"><h3>1. 查询与游标分页</h3><p>核对合法键类型，使用复合索引翻页、检索标签和标题前缀。</p></a></article>
  <article class="path-card"><a href="./writes"><h3>2. 事务写入</h3><p>批量写入、局部更新、处理重复键和清理过期记录。</p></a></article>
  <article class="path-card"><a href="./analytics"><h3>3. 分桶、关联与 Top-N</h3><p>按 15 分钟窗口统计请求，在一个事务中查出每位客户的两笔最高额订单。</p></a></article>
  <article class="path-card"><a href="./explain"><h3>4. 查询与存储诊断</h3><p>观察游标访问量、事务错误、升级阻塞与站点配额。</p></a></article>
</div>

## 按任务快速定位

| 任务 | IndexedDB 写法 | 跨库对照 |
| --- | --- | --- |
| 按时间翻页 | [复合键范围](./queries#pagination) | [游标分页](/matrix/sql-dialects/pagination) |
| 同一件商品满足两个条件 | [数组过滤](./queries#json) | [JSON 与数组](/matrix/sql-dialects/json-arrays) |
| 搜索标题开头 | [前缀检索](./queries#text) | [文本检索](/matrix/sql-dialects/text-search) |
| 更新与防重 | [写入](./writes#insert) · [更新](./writes#update) · [防重](./writes#upsert) · [删除](./writes#delete) | [幂等写入](/matrix/sql-dialects/upsert) |
| 统计与关联 | [键游标](./analytics#aggregation) · [跨仓库](./analytics#joins) · [Top-N](./analytics#window) | [区间分桶](/matrix/sql-dialects/aggregation) · [关联](/matrix/sql-dialects/joins-cte) · [窗口函数](/matrix/sql-dialects/window-topn) |
| 定位慢查询 | [诊断指标](./explain#explain) | [执行计划](/matrix/sql-dialects/explain) |

## 示例数据和辅助函数 {#helpers}

[采集案例](../sample-data-ops) 的订单、客户和事件仓库来自 [采集脚本](https://github.com/xy2401/hello-sql/blob/main/scripts/capture-browser-samples.mjs)。下文示例假定 `db` 已打开且包含所需仓库和索引。在 [IndexedDB 工作台](/playground/indexeddb) 中可用 [预置书单](../) 练习同样的 API，工作台只预建图书和课程相关仓库。

章节中的 `reqToPromise` 等函数是对原生事件的简单封装。处理游标时，调用 `continue()` 会再次使用原来的请求对象。

```javascript
function reqToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function continueCursor(cursor) {
  const next = reqToPromise(cursor.request)
  cursor.continue()
  return next
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('事务已中止'))
  })
}
```

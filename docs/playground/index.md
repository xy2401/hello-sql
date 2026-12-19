---
pageClass: playground-page
aside: false
---

# 🧪 实验台

从[第一条 SQL](./sqlite?example=select-basic)、[CSV 日销售额](./duckdb?example=csv-analysis)或 [JSONB 课程筛选](./pglite?example=jsonb-query)开始。打开示例只会填入代码，点击「运行」后才会执行。

<DatabaseWorkbench allow-engine-switch />

## 编辑和检查结果

- 在「查询 1」中选择示例。点击「＋」可并排保留多个草稿。同一引擎的标签共用连接，表和事务也会共享。
- `Ctrl/⌘ + Enter` 运行选区，无选区时运行整个编辑器。SQLite、DuckDB 和 PGlite 还可用 `Ctrl/⌘ + Shift + Enter` 运行光标所在的 SQL 语句。含多个步骤的事务练习应整段执行。
- 输入表名和句点可查看列名补全。点击「格式化」让常见 SQL 子句各占一行。
- 点击列名依次切换升序、降序和原顺序。筛选与排序只影响当前结果视图，CSV 导出遵循这一视图。
- 包含数值的结果可以展开「图表预览」。按当前顺序预览前 16 行，可选择柱状图、折线图或占比图。
- 「历史」记录最近 20 条成功运行的代码。「收藏」保存整个编辑器的内容，点击记录可重新载入。两者按引擎分别保存在当前浏览器中，请避免在共享设备输入敏感数据。

## 运行边界

- [四种 WASM 引擎](/products/wasm/) 和 [原生 IndexedDB](/products/indexeddb/) 均在浏览器本地 Worker 中运行。默认使用临时样例库，切换引擎或离开页面时会关闭旧连接。需要保留数据时，请先为支持的引擎打开「本地持久工作区」。
- SQLite、PGlite 与 IndexedDB 支持导出数据库或数据；DuckDB 支持注册本地 CSV、JSON、Parquet 文件。
- 每个结果集最多展示 1,000 行，超时会终止 Worker 并重新初始化连接。可用 SQL 在数据库内排序、过滤或聚合，再查看输出。
- 所有资产随站点构建，不从运行时 CDN 下载，也不连接远程数据库。

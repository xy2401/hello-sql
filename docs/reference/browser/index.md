# IndexedDB 与 WebAssembly 有什么区别

IndexedDB 管理数据，WebAssembly 运行代码。用 JavaScript 保存和查找对象，从 [IndexedDB](/products/indexeddb/) 开始。想在网页里运行 SQL 或 SurrealQL，进入 [\*-WASM](/products/wasm/) 选择数据库引擎。

## 两种入口怎么选

| 专题 | 适合做什么 | 试一试 |
| --- | --- | --- |
| [IndexedDB](/products/indexeddb/) | 直接使用浏览器原生 API，学习对象仓库、索引、事务和游标 | [按作者找书](/playground/indexeddb?example=author-books) |
| [\*-WASM](/products/wasm/) | 在浏览器中运行 SQLite、DuckDB、PostgreSQL 或 SurrealDB | [按日期汇总 CSV 订单](/playground/duckdb?example=csv-analysis) |

两种技术可以配合使用。例如，PGlite 用 WebAssembly 执行 PostgreSQL 查询，开启持久化后可以把数据库文件保存在 IndexedDB 中。

## 适用边界

同一网站可以保存本地数据，实际可用空间由浏览器管理。清除站点数据会影响已保存的工作区。离线应用还要考虑 [OPFS 与存储配额](/products/wasm/opfs) 和 [多设备同步](/products/indexeddb/local-first)。

## 版本阅读范围

[IndexedDB 规范演进](/products/indexeddb/version/) 收录了 2.0 推荐标准和 3.0 草案。[WASM 运行环境与版本](/products/wasm/version/) 记录各引擎版本与 OPFS 同步访问句柄的要求。各引擎在本站的运行模式见 [浏览器与 WASM 能力矩阵](/matrix/browser-wasm)。

## 推荐学习路线

- **原生 API**　[环境准备](/products/indexeddb/install) → [IndexedDB](/products/indexeddb/) → [调用与调试](/products/indexeddb/cli) → [常用查询语法](/products/indexeddb/syntax/)。
- **数据库引擎**　[\*-WASM](/products/wasm/) → [🧪 实验台](/playground/) → [SQL 方言对比](/matrix/sql-dialects/)。
- **离线应用**　[核心概念](/products/indexeddb/core-concepts) → [OPFS](/products/wasm/opfs) → [本地优先与同步](/products/indexeddb/local-first)。

## 实验入口与范围

[🧪 实验台](/playground/) 在当前浏览器执行查询。[示例数据操作](/products/indexeddb/sample-data-ops) 展示之前在 Chrome 中采集的 IndexedDB 复合索引游标与 Worker 内 OPFS 同步读写记录。关于浏览器实验与容器验证的区别，参见 [Docker 验证证据](/products/indexeddb/docker-tooling)。

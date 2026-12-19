# \*-WASM 运行环境与版本

`package.json` 固定了本站的浏览器运行包版本。要复现实验，请把包版本、引擎版本、浏览器版本和工作区模式分开记录。JavaScript 包的版本号与内部数据库引擎的版本号可能不同。

## 浏览器运行包

| 手册 | npm 包 | 本站固定版本 | 本站工作区 |
| --- | --- | --- | --- |
| [SQLite WASM](../sqlite) | `@sqlite.org/sqlite-wasm` | `3.53.0-build1` | 内存或 OPFS |
| [DuckDB-Wasm](../duckdb) | `@duckdb/duckdb-wasm` | `1.32.0` | 单线程内存分析 |
| [PGlite](../pglite) | `@electric-sql/pglite` | `0.5.4` | 内存或 IndexedDB |
| [SurrealDB WASM](../surrealdb) | `@surrealdb/wasm` | `3.0.3` | 内存或 IndexedDB |

SurrealDB 工作台同时使用 `surrealdb` JavaScript SDK `2.0.8`。比较其他版本的存储行为时，请同时核对 SDK 和 WASM 引擎，参阅 [官方 WASM 引擎说明](https://surrealdb.com/docs/reference/javascript/engines/wasm)。

## 确认运行中的引擎

在 [SQLite WASM 工作台](/playground/sqlite) 运行 `SELECT sqlite_version();`。在 [DuckDB-Wasm 工作台](/playground/duckdb) 或 [PGlite / PostgreSQL WASM 工作台](/playground/pglite) 运行 `SELECT version();`。将结果与本页的包版本一起保存，便于定位查询结果差异。

## 浏览器能力

- [OPFS 与同步访问句柄](./opfs-syncaccesshandle) 介绍专用 Worker 中同步文件访问的兼容性和迁移检查。
- [浏览器与 WASM 能力矩阵](/matrix/browser-wasm) 对比本站实际启用的持久化方式。
- [IndexedDB 版本演进](/products/indexeddb/version/) 介绍浏览器原生对象存储规范。

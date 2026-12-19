# WASM 成熟度目录

[🧪 实验台](/playground/) 提供四种 WebAssembly 数据库引擎。下表按上游维护、Worker 支持、持久化和本站接入情况区分可运行的引擎与仅供参考的项目。

| 项目 | 对应数据库 | 级别 | 存储方式 | 实验入口或收录范围 |
| :--- | :--- | :--- | :--- | :--- |
| [SQLite WASM](/products/wasm/sqlite) | SQLite | 核心 | OPFS / 内存 | [运行事务示例](./sqlite?example=transaction-rollback) |
| [DuckDB-Wasm](/products/wasm/duckdb) | DuckDB | 核心 | 内存与文件导入 | [汇总 CSV 订单](./duckdb?example=csv-analysis) |
| [PGlite](/products/wasm/pglite) | PostgreSQL | 核心 | IndexedDB / 内存 | [查询 JSONB](./pglite?example=jsonb-query) |
| [SurrealDB WASM](/products/wasm/surrealdb) | SurrealDB | 核心 | IndexedDB / 内存 | [读取关联记录](./surrealdb?example=record-links) |
| sql.js | SQLite | 社区成熟 | 内存，应用自行保存 | 目录收录，不重复提供内核 |
| wa-sqlite | SQLite | 社区成熟 | 多种 VFS | 目录收录，适合研究 VFS |
| absurd-sql | SQLite | 历史实验 | IndexedDB | 只保留架构参考 |
| MySQL / MariaDB 浏览器移植 | MySQL 系 | 实验 | 不统一 | 仅收录，本站未接入 |
| Redis / Valkey 浏览器移植 | Redis 系 | 实验 | 不统一 | 仅收录，本站未接入 |

## 浏览器原生存储

[IndexedDB](/products/indexeddb/) 是浏览器内置的对象数据库。可以直接用 JavaScript [按作者索引找书](./indexeddb?example=author-books)。PGlite 和 SurrealDB WASM 在持久模式下也会用 IndexedDB 保存数据。

各引擎的包版本见 [运行环境与版本](/products/wasm/version/)，导入、导出和存储限制见 [浏览器与 WASM 能力矩阵](/matrix/browser-wasm)。

# \*-WASM 总览

`*-WASM` 中的星号代表不同的数据库引擎。浏览器加载编译好的 [WebAssembly](https://developer.mozilla.org/zh-CN/docs/WebAssembly) 模块后，就能在本地执行 SQL 或 SurrealQL。选择引擎时，先看想验证哪种查询。

## 实验入口与范围

初次学习 SQL 可以从 SQLite 的回滚示例开始。下面四个引擎都在浏览器本地执行，适合核对单次查询的结果和行为。

| 引擎手册 | 适合练习 | 直接打开示例 |
| --- | --- | --- |
| [SQLite WASM](./sqlite) | 事务、约束和本地数据库文件 | [回滚一次加分](/playground/sqlite?example=transaction-rollback) |
| [DuckDB-Wasm](./duckdb) | 对 CSV、JSON 和 Parquet 文件做分组分析 | [按天汇总销售额](/playground/duckdb?example=csv-analysis) |
| [PGlite · PostgreSQL](./pglite) | PostgreSQL 方言与 JSONB 操作符 | [按分类筛选章节](/playground/pglite?example=jsonb-query) |
| [SurrealDB WASM](./surrealdb) | 用 SurrealQL 遍历记录链接 | [从报名记录查学员](/playground/surrealdb?example=record-links) |

打开示例后，等工作台就绪再点击「运行」。每份手册都给出了初始数据的预期结果和一个可以继续修改的练习。

## 刷新后数据还在吗

WebAssembly 负责执行引擎代码。能否重新打开写入的数据，取决于引擎使用的存储方式和工作区设置。

| 引擎 | 临时模式 | 在本站保存数据的方式 |
| --- | --- | --- |
| SQLite WASM | 内存数据库 | [OPFS](./opfs) 同步访问句柄池 |
| DuckDB-Wasm | 内存分析与文件导入 | 仅提供内存工作区，重新初始化后需再次导入自己的文件 |
| PGlite | `memory://` | `idb://` 使用 IndexedDB 保存 PostgreSQL 数据目录 |
| SurrealDB WASM | `mem://` | 本站 3.x 引擎用 `indxdb://` 保存到 IndexedDB |

需要保留实验数据时，先进入「数据库概览」，勾选「本地持久工作区」，确认实际存储方式后再写入。若出现回退到内存的提示，重新初始化会丢失当前会话的修改。重要数据应另行备份。

## 什么时候直接用 IndexedDB

网页只需要按作者查询本地书单时，可以直接用 [IndexedDB](/products/indexeddb/) 的作者索引。若需要复用 PostgreSQL 的 JSONB 查询，可以用 PGlite 执行 SQL，同时让 IndexedDB 在底层保存数据。

浏览器实验适合核对查询语义。要评估多用户连接、服务端鉴权或集群故障恢复，还需在对应的服务环境中验证。

[运行环境与版本](./version/) · [浏览器与 WASM 能力矩阵](/matrix/browser-wasm) · [WASM 成熟度目录](/playground/catalog)

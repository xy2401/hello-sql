# 浏览器与 WASM 能力矩阵

<EngineSupportTable />

| 运行环境 | 默认模式 | 持久模式 | Worker | 主要限制 |
| :--- | :--- | :--- | :--- | :--- |
| SQLite WASM | 内存 DB | OPFS SAH Pool | 外层 Dedicated Worker | 同一 pool 不支持并发实例 |
| DuckDB-Wasm | 内存分析 | 不支持持久工作区 | 外层 Worker + DuckDB Worker | 本站使用单线程版本，重新初始化后需再次导入文件 |
| PGlite | `memory://` | `idb://` | Dedicated Worker | 单实例 PostgreSQL，不模拟集群 |
| SurrealDB WASM | `mem://` | `indxdb://` | Dedicated Worker | 与服务端功能边界需验证 |
| IndexedDB | 临时命名库 | 版本化工作区 | Dedicated Worker | 事件式事务生命周期 |

## 静态托管策略

WASM 和 Worker 资源随站点一起构建，运行时从本站加载。浏览器无法启用持久化时，请查看工作台的存储状态和提示。各引擎的文件与数据保存方式见 [\*-WASM 手册](/products/wasm/)，原生对象仓库和事务见 [IndexedDB 手册](/products/indexeddb/)。

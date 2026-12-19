---
pageClass: playground-page
aside: false
---

# PGlite / PostgreSQL WASM 工作台

在「查询 1」选择「从 JSONB 筛选课程」，使用 PostgreSQL 的 `@>` 包含运算符提取「SQL 基础」分类。预期返回 3 行，分数依次为 94、89、88。

<DatabaseWorkbench engine="pglite" title="PGlite / PostgreSQL 工作台" />

尝试将示例里的「SQL 基础」改为「性能」。`->>` 取得文本，转换成 `numeric` 后再按数值排序，结果应为 92、91。

## 与服务端 PostgreSQL 的关系

PGlite 是 PostgreSQL 的 WASM 构建。临时模式使用 `memory://`，持久模式使用 `idb://hello-sql-v1-pglite-{workspace}`。查询标签共用同一个会话。复制、高可用、连接池和网络鉴权仍需服务端 PostgreSQL 环境。

官方资料：[PGlite](https://pglite.dev/docs/about)、[文件系统](https://pglite.dev/docs/filesystems)。

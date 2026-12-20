---
aside: false
sidebar: false
pageClass: sample-data-ops-page
---

# 数据库产品总览

每份手册按主要用途归入一个分类。要用浏览器原生 API 保存对象，请看 [IndexedDB](/products/indexeddb/)。要在网页中运行数据库引擎，请看 [\*-WASM](/products/wasm/)。

可以按产品名、语言或接口搜索，也可以查看 [分析与分布式 SQL](/matrix/architecture)、[向量能力与版本](/matrix/vector-support) 或 [数据库选型助手](/reference/selection/)。

<DatabaseCatalogGrid />

## 怎样核对示例

- **向量检索**可以跨产品分类筛选。先看[过滤顺序](/matrix/vector)，再用[电影检索实测](/matrix/vector-benchmark)核对哪些产品保留了真实排名。

- **浏览器实验**在本机执行，预置数据和引擎版本见 [🧪 实验台](/playground/)。
- **采集案例**来自已保存的运行记录，具体产品、版本与状态见 [查询案例库](/reference/examples/)。
- **手册示例**讲解输入和预期值。打开产品卡片的 **手册实测** 可查看已执行的代码、原始输出、版本和镜像摘要。手册选用的版本或客户端可能与采集环境不同，核对时以实测范围为准。可以对照 [连接串与驱动对照](/matrix/connection-strings) 判断程序需要独立服务、嵌入库还是浏览器 API。

---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Neo4j 示例数据操作

查看 Docker 容器（Neo4j 2025.08.0 Community · Cypher 5 Slotted Runtime）实测采集的图查询结果、总 `DB Hits` 内存访问计数与 `PROFILE` 算子树剖析。对应图模式匹配与防环守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/neo4j.json" />

## 数据与运行范围

本组包含 8 条纯净 Cypher 语句，基于带唯一性约束、复合 `RANGE INDEX` 与 `TEXT INDEX` 的确定性业务图谱构建，覆盖复合 `RANGE` 索引双键游标深分页与属性缺失（`null`）语义、`UNWIND` 构造 15 分钟连续时间轴配合 `OPTIONAL MATCH` 空桶补零、Cypher 2025 显式变量作用域 `CALL (c) { ... LIMIT 2 }` 横向关联 Top-N、有界变长路径 `[:DEPENDS_ON*1..4]` 防环下游依赖遍历、`shortestPath` 双向 BFS 最短调用链与累计 P99 预算、品类分组 TopK 堆限界排序、`TEXT INDEX` 加速 `CONTAINS` 子串匹配，以及先锚定端点再合并关系的分步 `MERGE` 幂等更新。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 neo4j-samples](https://github.com/xy2401/hello-docker/tree/main/compose/neo4j-samples)。

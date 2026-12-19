---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# OpenSearch 示例数据操作

查看 Docker 容器（OpenSearch 3.2.0 · Apache Lucene 10.2.2）实测采集的 REST JSON DSL 检索/聚合结果、协调节点 `took` 耗时与 `"profile": true` 分片级 Lucene 算子微秒分解。对应映射设计与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/opensearch.json" />

## 数据与运行范围

本组包含 8 个可直接提交至 `POST /catalog_orders/_search` 的纯净 JSON DSL 请求体，基于严格显式映射（`dynamic: "strict"`）的单分片索引构建，覆盖 `bool.filter` 免算分过滤与 `search_after` 确定性复合键深分页、`date_histogram` 空桶补零与 `cardinality` (HLL++) 近似去重、`range` 自定义金额区间聚合、`terms` 嵌套 `top_hits` 分组 Top-N、`collapse` 顶层字段折叠、`type: "nested"` 独立子文档同元素约束（剔除扁平化跨元素误命中）、OpenSearch 专属 `type: "flat_object"` 动态键值防映射爆炸，以及 `type: "wildcard"` 3-gram 叠加 `match` BM25 全文检索。

每次采集剖析前均调用 `_cache/clear` 清空分片缓存以记录真实的 Lucene 算子耗时。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 opensearch-samples](https://github.com/xy2401/hello-docker/tree/main/compose/opensearch-samples)。

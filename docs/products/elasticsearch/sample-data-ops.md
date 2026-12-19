---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Elasticsearch 示例数据操作

查看 Docker 容器（Elasticsearch 9.1.3 · Apache Lucene 10.2.2）实测采集的 REST JSON DSL 检索/聚合结果、协调节点 `took` 耗时与 `"profile": true` 分片级 Lucene 算子微秒分解。对应映射设计与避坑守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/elasticsearch.json" />

## 数据与运行范围

本组包含 8 个可直接提交至 `POST /catalog_orders/_search` 的纯净 JSON DSL 请求体，基于严格显式映射（`dynamic: "strict"`）的单分片测试索引构建，覆盖 `bool.filter` 免算分过滤与 `search_after` 游标深分页、`date_histogram` 空桶补零与 `cardinality` (HLL++) 近似去重、`range` 自定义数值分档、`terms` 嵌套 `top_hits` 分组 Top-N、`collapse` 顶层字段折叠去重、`type: "nested"` 独立子文档同元素匹配（排除扁平化跨元素假阳性）、`type: "flattened"` 动态键值标签过滤，以及 `type: "wildcard"` 3-gram 前导通配叠加 `match` BM25 全文检索。

每次采集剖析数据前均调用 `_cache/clear` 清空分片缓存以记录真实的 Lucene 算子执行耗时。复现脚本、Compose 配置与原始记录见 [Hello Docker 的 elasticsearch-samples](https://github.com/xy2401/hello-docker/tree/main/compose/elasticsearch-samples)。

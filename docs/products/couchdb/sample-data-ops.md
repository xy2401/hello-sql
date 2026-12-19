---
title: 示例数据操作
aside: false
pageClass: sample-data-ops-page
---

# Apache CouchDB 示例数据操作

查看 Docker 容器（Apache CouchDB 3.5.2）实测采集的 Mango `/_find` 查询、Design Document MapReduce 视图与 `_bulk_docs` MVCC 写入结果，以及 `/_explain` 索引选择与 `execution_stats: true` 键/文档扫描比剖析。对应语法与索引守则见[常用查询语法](./syntax/)。

<SampleDataWorkbench dataset-url="/sample-data/couchdb.json" />

## 数据与运行范围

本组包含 8 个可直接提交至 CouchDB HTTP REST API 的纯净 JSON 请求体，覆盖显式 `use_index` 复合 Mango 索引范围过滤、复合排序键游标深分页（规避高偏移 `skip`）、显式 JSON `null` 与字段缺失（`$exists: false`）及空字符串三态区分、标签数组 `$all` 与 `$in` 组合筛选、对象数组 `$elemMatch` 单元素多条件匹配、`partial_filter_selector` 稀疏部分索引、Design Document MapReduce 视图原生 Erlang `_stats` 分组预聚合，以及 `_bulk_docs` MVCC `_rev` 乐观并发冲突拦截。

复现脚本、Compose 配置与校验哈希见 [Hello Docker 的 couchdb-samples](https://github.com/xy2401/hello-docker/tree/main/compose/couchdb-samples)。

<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# OceanBase 向量存储与检索

## 类型与版本 {#storage}

本例在 OceanBase 4.3.5 的 MySQL 模式租户中定义 `VECTOR(n)`。先核对版本、租户模式与[向量函数](https://docs.oceanbase.com/oceanbase-database/V4.3.5-vector-function)。同一大版本的不同补丁可能提供不同的函数。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id INT PRIMARY KEY, released INT, v VECTOR(2));
INSERT INTO clips VALUES (1, 1999, '[1,0]'), (2, 2004, '[0.8,0.6]');
SELECT id, COSINE_DISTANCE(v, '[1,0]') AS d
FROM clips WHERE released >= 2000 ORDER BY d LIMIT 5;
```

## 距离与排序 {#distance}

`COSINE_DISTANCE` 返回距离，升序取最近项。上例筛选后只剩第二条，距离约为 0.2。本批电影以 `1 - d / 2` 统一量纲。

## 索引与执行计划 {#index}

先用普通 `ORDER BY` 获得精确对照。尝试 HNSW 时核对租户资源、距离函数、索引定义和近似查询语法，再查执行计划。参阅 [4.3.5 稠密向量索引](https://docs.oceanbase.com/oceanbase-database/V4.3.5-dense-vector-index-overview)。

## 过滤与混合检索 {#hybrid}

在选定租户内还要检查业务权限、年份和电影键。混合检索时，让标题通道和语义通道都带上这些限制，合并前核对各自返回的可见电影数。

## 电影检索与验证 {#movies}

真实程序在一次性租户中用 `LOAD DATA LOCAL INFILE` 导入文本表。文件由采集器从锁定的只读输入生成。使用精确距离，没有测量多节点扩展性或近似索引性能。

<VectorEvidence product="oceanbase" />

### 采集源码

<<< ../../../demos/oceanbase/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

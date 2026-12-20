<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# DuckDB 向量存储与检索

## 类型与版本 {#storage}

固定长度数组 `FLOAT[2]` 可以直接参与相似度计算。`FLOAT[]` 是变长列表，来自 CSV 或 JSON 的列要先校验长度并转换成固定长度。参阅 [DuckDB 数组函数](https://duckdb.org/docs/stable/sql/functions/array)。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id INTEGER, released INTEGER, v FLOAT[2]);
INSERT INTO clips VALUES (1, 1999, [1,0]), (2, 2004, [0.8,0.6]);
SELECT id, array_cosine_similarity(v, [1,0]::FLOAT[2]) AS similarity
FROM clips WHERE released >= 2000
ORDER BY similarity DESC, id LIMIT 5;
```

## 距离与排序 {#distance}

`array_cosine_similarity` 返回原始余弦相似度，按降序取最近项。距离可用 `array_cosine_distance`，改为升序。两侧长度要相同，坐标不能为 NULL。

## 索引与执行计划 {#index}

[VSS 扩展](https://duckdb.org/docs/lts/core_extensions/vss)提供 HNSW。检查扩展是否已经加载、索引度量和查询写法能否匹配，再看 `EXPLAIN` 是否出现向量索引扫描。这里主动关闭自动加载和安装，使用内置数组运算。

## 过滤与混合检索 {#hybrid}

分析任务可以先按日期、标签和权限选出候选，再对数组计算精确分数。关键词结果来自另一张表时，使用唯一文档键关联，防止一对多的标签行重复占据 Top-K。

## 电影检索与验证 {#movies}

CSV 导入指定列的类型和分隔符。电影数组为 `FLOAT[2048]`，窗口函数在每个查询与年份范围内独立编号。本轮验证原生 DuckDB CLI，与浏览器的 DuckDB-WASM 分开记录。

<VectorEvidence product="duckdb" />

### 采集源码

<<< ../../../demos/duckdb/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

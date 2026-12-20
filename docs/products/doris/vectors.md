<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# Apache Doris 向量存储与检索

## 类型与版本 {#storage}

在 Doris 3.x 中，可将坐标存入 `ARRAY<FLOAT>` 并调用 [COSINE_DISTANCE](https://doris.apache.org/docs/3.x/sql-manual/sql-functions/scalar-functions/distance-functions/cosine-distance/)。数组本身没有固定维数约束，写入前检查长度、空元素和全零行。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id INT NOT NULL, embedding ARRAY<FLOAT> NOT NULL)
DUPLICATE KEY(id) DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO clips VALUES (1, [1.0, 0.0]), (2, [0.8, 0.6]);
SELECT id, COSINE_DISTANCE(embedding, CAST([1.0, 0.0] AS ARRAY<FLOAT>)) AS d
FROM clips ORDER BY d, id LIMIT 2;
```

## 距离与排序 {#distance}

距离按升序排列，两个候选的距离分别约为 0、0.2。检索程序用 `1 - COSINE_DISTANCE(...) / 2` 转为与 MongoDB 一致的分数，再取每部电影的最大值。

## 索引与执行计划 {#index}

[Doris 4.x 的 ANN 索引](https://doris.apache.org/docs/4.x/table-design/index/vector-index/practical-guide/)提供独立的近似查询方式。要用内积模拟余弦相似度，应先单位化，再按 `inner_product_approximate` 降序检索。使用 `EXPLAIN` 检查 Top-N 和索引路径。本轮 3.0.8 走的是精确函数。

## 过滤与混合检索 {#hybrid}

分区和业务过滤可先减少参与打分的行数。若同时使用倒排索引查标题，保留各通道的电影键与名次，分组去重后再融合。模型版本也应纳入条件。

## 电影检索与验证 {#movies}

实测中，单节点 BE 通过 Stream Load 接收 JSON 数组，程序检查每批加载行数。共享导入脚本和用于评分的 SQL 分开展示。样例的单副本设置只适合临时演示。

<VectorEvidence product="doris" />

### 采集源码

<<< ../../../demos/doris/vectors/search.sql

### 建表与批量导入

<<< ../../../demos/vectors/import_olap.py

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

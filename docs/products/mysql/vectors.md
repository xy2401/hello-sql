<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# MySQL 向量存储与检索

## 类型与版本 {#storage}

MySQL 9.0 起提供 `VECTOR(n)` 与字符串转换函数。按 [MySQL 向量函数手册](https://dev.mysql.com/doc/refman/9.4/en/vector-functions.html)核对发行版。`DISTANCE()` 面向支持该能力的 HeatWave on OCI 或 MySQL AI 部署，普通 Community 和 Commercial 发行版不包含这个函数。

## 写入与查询 {#query}

```sql
CREATE TABLE clips (id INT PRIMARY KEY, embedding VECTOR(2));
INSERT INTO clips VALUES (1, STRING_TO_VECTOR('[1,0]'));
SELECT id, VECTOR_DIM(embedding), VECTOR_TO_STRING(embedding) FROM clips;

-- 仅在支持 DISTANCE 的部署中执行
SELECT id, DISTANCE(embedding, STRING_TO_VECTOR('[0.8,0.6]'), 'COSINE') AS d
FROM clips ORDER BY d LIMIT 5;
```

## 距离与排序 {#distance}

余弦距离升序，单条演示数据应得到接近 0.2 的距离。`STRING_TO_VECTOR` 把坐标字符串解码成向量，不会从一段自然语言生成嵌入。

## 索引与执行计划 {#index}

存储类型和转换函数不能证明有 ANN 加速。请按部署查阅 [HeatWave 的向量函数](https://dev.mysql.com/doc/heatwave/en/mys-hw-vector-functions.html)，运行 `EXPLAIN` 确认计算在哪里发生。不要将 MariaDB 的 `VECTOR INDEX` 语法直接套用。

## 过滤与混合检索 {#hybrid}

可先用租户与状态字段筛选。若部署只支持存取，让应用读取候选并精算，再和 FULLTEXT 返回的文档键融合。记录候选截断位置，防止权限过滤在最后才发生。

## 电影检索与验证 {#movies}

**普通 SQL 精算**。本次运行的是 MySQL 8.4 Community。输入存入 JSON 列，[JSON_TABLE](https://dev.mysql.com/doc/refman/8.4/en/json-table-functions.html) 用 `FOR ORDINALITY` 对齐坐标，按行汇总平方和及四个点积，再计算余弦分数。每行必须有 2,048 个有效坐标且模长大于零。上面的 MySQL 9.x `VECTOR` 和特定部署的 `DISTANCE()` 均未参与本次检索，结果不代表原生向量或 ANN 索引性能。

<VectorEvidence product="mysql" />

### 采集源码

<<< ../../../demos/mysql/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

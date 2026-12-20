<script setup lang="ts">
import VectorEvidence from '../../.vitepress/theme/components/VectorEvidence.vue'
</script>

# SQL Server 向量存储与检索

## 类型与版本 {#storage}

[SQL Server 2025 的 VECTOR 类型](https://learn.microsoft.com/en-us/sql/t-sql/data-types/vector-data-type?view=sql-server-ver17)默认使用 float32，维度上限为 1,998。float16 的上限为 3,996，在 SQL Server 2025 中属于预览能力。先确认引擎、数据库设置和驱动对半精度的支持。

## 写入与查询 {#query}

```sql
CREATE TABLE dbo.Clips (id int PRIMARY KEY, embedding VECTOR(2));
INSERT INTO dbo.Clips VALUES (1, '[1,0]'), (2, '[0.8,0.6]');
DECLARE @q VECTOR(2) = '[1,0]';
SELECT TOP (2) id, VECTOR_DISTANCE('cosine', embedding, @q) AS distance
FROM dbo.Clips
ORDER BY distance, id;
```

## 距离与排序 {#distance}

`VECTOR_DISTANCE` 声明度量后返回距离。`cosine` 对相同方向返回接近 0 的值。用 `TOP` 与 `ORDER BY` 获得逐行计算的基准。

## 索引与执行计划 {#index}

查阅 [CREATE VECTOR INDEX](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-vector-index-transact-sql?view=sql-server-ver17)。SQL Server 2025 的向量索引和 `VECTOR_SEARCH` 属于预览范围。使用 DiskANN 时要分别核对受支持的基类型、维数和实际执行计划。

## 过滤与混合检索 {#hybrid}

用精确查询的 `WHERE` 限定可见行，再比较带过滤条件的候选召回。若还需要全文检索，使用文档主键对齐 `CONTAINSTABLE` 等返回的候选，按名次融合。

## 电影检索与验证 {#movies}

**普通 SQL 精算**。本次使用 SQL Server 2022 CU14，将完整数组导入 `varchar(max)`，由 [OPENJSON](https://learn.microsoft.com/en-us/sql/t-sql/functions/openjson-transact-sql?view=sql-server-ver16) 展开并按从零开始的坐标键对齐，用 `float` 累加点积和平方和。每行核对 2,048 个有效坐标，未截断末尾 50 维或改用半精度。本次没有执行上面 SQL Server 2025 的 `VECTOR`、`VECTOR_DISTANCE` 或向量索引语法。

<VectorEvidence product="mssqlserver" />

### 采集源码

<<< ../../../demos/sql-server/vectors/search.sql

[向量能力与版本](/matrix/vector-support) · [比较查询与混合检索](/matrix/vector-queries) · [电影检索实测](/matrix/vector-benchmark)

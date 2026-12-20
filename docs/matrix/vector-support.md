---
aside: false
---

<script setup lang="ts">
import VectorCapabilities from './VectorCapabilities.vue'
</script>

# 向量能力与版本

能保存浮点数组、能精确计算距离、能建立近似索引是三项独立能力。先核对当前版本和部署方式，再选择查询接口。

输入产品名、函数、索引名或“普通 SQL 精算”筛选。箭头 ↑ 表示距离升序，↓ 表示相似度或得分降序。点击数据库名查看类型、写入和查询。电影实测一栏只标记有本批次原始记录的产品。

<VectorCapabilities />

[MySQL 8.4](../products/mysql/vectors#movies) 和 [SQL Server 2022](../products/mssqlserver/vectors#movies) 单列为**普通 SQL 精算**。两者展开 JSON 数组后在数据库内计算完整余弦排名。表中的原生类型、距离函数与索引条件适用于各自注明的版本和部署。

## 选对比较范围

- **已有关系型业务表**。先用 [PostgreSQL](../products/postgresql/vectors)、[MariaDB](../products/mariadb/vectors) 等做带权限和时间条件的精确查询，再测相同条件下的近似索引。
- **分析与批量重排**。从 [DuckDB](../products/duckdb/vectors)、[Doris](../products/doris/vectors) 或 [StarRocks](../products/starrocks/vectors) 的数组函数开始。检查向量长度、是否已归一化、函数的返回方向。
- **检索与推荐**。用 [MongoDB](../products/mongodb/vectors)、[Milvus](../products/milvus/vectors) 或 [Qdrant](../products/qdrant/vectors) 核对过滤位置与索引参数。涉及语义和关键词两路召回时，另见[混合检索](./vector-queries#fusion)。

本表描述具体接口和部署条件，不能用某个云服务的功能推断同名开源版本也能执行。没有本轮实测表示缺少同一数据、同一流程的记录。读写字节或自定义程序可以计算相似度，单凭这些能力无法证明产品带有向量索引。

[动手验证过滤顺序](./vector) · [查看电影检索实测](./vector-benchmark)

---
aside: false
---

<script setup lang="ts">
import { data } from '../.vitepress/theme/data/vectorEvidence.data'
import VectorEvidence from '../.vitepress/theme/components/VectorEvidence.vue'
</script>

# 电影检索实测

用同一份真实电影向量核对 {{ data.totals.products }} 款数据库的 {{ data.totals.rankings }} 组排名。切换数据库、查询电影和年份，比较每个位置的片名与分数。其中 {{ data.totals.approximate }} 款可以切换精确与近似结果。页面读取已验证的采集记录，选择选项不会连接外部数据库。

本轮将 [MySQL 8.4](../products/mysql/vectors#movies) 和 [SQL Server 2022](../products/mssqlserver/vectors#movies) 单列为**普通 SQL 精算**。它们分别使用 `JSON_TABLE` 和 `OPENJSON` 展开坐标，直接计算点积和模长，未调用原生向量函数或 ANN 索引。SQLite 也使用 `json_each` 展开数组，详见[该产品的实测源码](../products/sqlite/vectors#movies)。

<VectorEvidence />

## 样本与独立对照 {#dataset}

数据来自 [MongoDB 官方电影集合](https://www.mongodb.com/docs/manual/sample-data/sample-mflix/)。取 `embedded_movies` 中 3,403 条已有的 2,048 维 float32 向量，按片名和年份归为 3,278 部电影。10 条含范围的年份取起始年。同年同名的不同作品也可能归入同一组。全程复用原始向量，没有请求付费嵌入服务。

参考程序对 The Matrix、The Great Train Robbery、The Dark Knight、Inception 分别查询全库和 2000 年起上映的电影。先排除查询电影，再按电影保留最高分，按分数降序、键升序取五项。将余弦相似度 s 统一换成 `(1 + s) / 2`。精确结果必须逐名匹配，绝对误差不超过 `0.00001`。展示保留七位小数，校验使用原始值。

本轮有 {{ data.totals.modes }} 种产品与检索模式组合，每种组合验证 8 组前五名。包含年份条件的查询只过滤候选，查询电影本身可以早于 2000 年。各产品源码保留对应的 SQL、集合定义、字段、导入和查询方式。

## 怎样读耗时和召回率 {#method}

- **正确性**。每个查询的 Recall@5 等于实际前五名与参考前五名相同的电影键数量除以 5，再对四个查询取平均值。命中集合相同仍可能名次不同，表格可逐行核对。
- **采样**。WSL 中用 Rootless Podman 运行临时服务。每种模式、每个范围先为每部电影预热一次，交错执行五轮。20 个计时值升序排列，P50 取第 10 个，P95 取第 19 个。
- **计时范围**。从客户端发起请求到取得候选，包含协议、传输、服务执行与取回结果。{{ data.totals.timed }} 款数据库共记录 {{ data.totals.samples }} 次请求。MongoDB 使用 mongosh，Redis 与 Valkey 使用 RESP，Cassandra 使用镜像自带的 Python 驱动，其他计时服务使用 HTTP。初始化、导入、建索引和客户端按电影取最高分均不计入。其余 {{ data.totals.products - data.totals.timed }} 款只校验 SQL 返回的排名与分数，不用导入和查询的总耗时推算单次延迟。
- **适用范围**。Qdrant 请求 `hnsw_ef=48`，MongoDB 近似模式使用 `numCandidates=120`，两者取回 24 条候选再按电影归并。Neo4j 索引模式先取 120 条再筛选年份，Elasticsearch 和 OpenSearch 则在向量查询中给出过滤条件。程序、协议、返回行数和过滤位置均会影响耗时，建议优先对照同一产品的两种模式。样本量小，精确模式与近似模式可能得到相同排名。四个查询的结果不能代表更大语料、并发压力或生产延迟。

## 复现与扩展 {#replay}

在 [Hello Docker](https://github.com/xy2401/hello-docker/blob/main/docs/support/vectors.md) 使用现有官方归档准备只读 `movies.f32`，将 `HELLO_DOCKER_HOME` 指向其检出路径。进入干净的 Hello SQL 仓库，在 WSL 中选取已经缓存好对应镜像的产品。

```sh
npm run collect:vectors -- postgresql duckdb sqlite
npm run collect:vectors -- mongodb milvus qdrant surrealdb
npm run collect:vectors -- doris starrocks oceanbase yugabytedb
npm run collect:vectors -- redis valkey cassandra
npm run collect:vectors -- mariadb cockroachdb tidb clickhouse timescaledb
npm run collect:vectors -- neo4j elasticsearch opensearch oracle
npm run collect:vectors -- mysql mssqlserver
```

原始输出按产品保存在 `demos/<产品>/vectors/`。每次读取都验证源码、命令、输入文件与输出摘要。对照 [Hello Lang 的 19 份程序](https://github.com/xy2401/hello-lang/blob/main/docs/matrix/vector-movies.md)，可以复算 The Matrix 的全库前五名。

[比较产品与版本](./vector-support) · [检查过滤与排序](./vector-queries) · [查看原始 MongoDB 样本操作](/products/mongodb/sample-data-ops#search-capture)

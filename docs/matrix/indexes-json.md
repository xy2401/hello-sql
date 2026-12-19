# 索引、搜索与 JSON

不同索引结构决定了点查、范围扫描、半结构化数组匹配与全文分词的吞吐上限与写入放大代价。具体到各数据库的查询写法、同元素匹配与踩坑红线，请结合 [SQL 方言与跨库常用查询对比（JSON 与数组）](./sql-dialects#json-arrays) 和 [模糊与全文检索对照](./sql-dialects#text-search) 一并核对。

## 核心索引结构选型矩阵

| 索引 / 存储结构 | 擅长负载 | 代表实现与推荐操作符 | 主要代价与工程红线 |
| :--- | :--- | :--- | :--- |
| **B-tree / LSM 有序索引** | 等值点查、区间范围、前缀匹配、有序游标分页 | 主流关系库默认索引、MongoDB 单键/复合索引（ESR 原则）、Cassandra/ScyllaDB 分区+聚簇键 | 随机写放大与页分裂；PostgreSQL 非 `C` 区域下前缀 `LIKE 'abc%'` 需建 `text_pattern_ops`；SQLite `LIKE` 前缀需列为 `NOCASE` |
| **JSON / 多值倒排索引（GIN / Multi-Valued / Multikey）** | JSON 包含、标签交并集、对象数组元素检索 | PostgreSQL `GIN (col jsonb_path_ops)`（配 `@>` / `@?` / `@@`）；MySQL 8.0+ 多值索引 `CAST(tags AS ... ARRAY)`（配 `MEMBER OF` / `JSON_OVERLAPS`）；SQL Server 2025 原生 `json` + `CREATE JSON INDEX`；MongoDB Multikey 索引 | 写入与索引体积放大；PG 的 `->>` 与 `jsonb_path_exists()` 函数形式**不走 GIN**；MySQL 建多值索引为 `ALGORITHM=COPY`；MongoDB 复合多键索引**最多含 1 个数组字段**且不可作分片键 |
| **搜索引擎嵌套与动态键值（Nested / Flattened / Wildcard）** | 对象数组多属性同元素检索、高动态标签、任意子串日志匹配 | Elasticsearch / OpenSearch `"type": "nested"`（防扁平化跨元素错配）、`"type": "flattened"`（防 Mapping 爆炸）、`"type": "wildcard"`（3-gram 加速 `*abc*` 与正则） | `nested` 独立隐藏文档使写入/查询开销倍增（默认限 50 嵌套字段 / 单文档 1 万嵌套对象）；`flattened` 不支持数值范围与高亮 |
| **全文分词与三元组索引（Full-Text / Trigram）** | 自然语言检索、BM25 相关性排序、中日韩子串模糊匹配 | Elasticsearch/OpenSearch 倒排（`BM25`）；MongoDB `$search`（Lucene）；PostgreSQL `tsvector` + GIN / `pg_trgm` (`gin_trgm_ops`)；MySQL `FULLTEXT WITH PARSER ngram`；SQLite `FTS5` (`tokenize='trigram'`)；ClickHouse 26.2+ GA `text` 倒排索引（`hasAllTokens`）；Oracle Text `CONTEXT` (`CHINESE_LEXER`) | 存储体积与分词构建开销；MySQL `ngram` 改分词长度须重启重建；Oracle Text 默认需手动或定时 `SYNC_INDEX`；SQL Server 每表限 1 个全文索引且异步填充 |
| **列式存储、稀疏主键与 Zonemap** | 大宽表扫描、高压缩比聚合、时间区间裁剪 | ClickHouse `MergeTree`（默认每 8,192 行一个稀疏主键 Granule）、DuckDB 行组 min/max Zonemap、TimescaleDB 超表 Chunk 分区裁剪 | 单行高频点更新与短事务代价高；ClickHouse 更新采用 `ReplacingMergeTree` 后台异步合并，`ORDER BY` 列不可变 |
| **图邻接与向量近似索引（HNSW / IVF）** | 多跳关系遍历、语义嵌入 Top-K 相似度检索 | Neo4j 免索引邻接、PostgreSQL `pgvector`、Elasticsearch `dense_vector` kNN、MongoDB `$vectorSearch` | HNSW 内存驻留开销高、构建耗时长；向量预过滤（Pre-filtering）需与标量过滤字段协同设计索引 |

## 半结构化 JSON 建模边界

1. **何时提升为关系列 / 强类型子列**：高频参与 `JOIN`、唯一约束、`ORDER BY` 游标分页或高基数聚合分组的核心稳定字段，应提升为普通强类型列（或生成列 / ClickHouse 25.3+ 列式 `JSON` 子路径）。
2. **何时保留为二进制 JSON**：随业务快速演进的扩展属性、外部 Webhook 原始载荷、仅按主键整体读写或低频按路径包含过滤的对象，优先使用二进制格式（PostgreSQL `JSONB`、Oracle 21c+ 原生 `JSON`、SQL Server 2025 原生 `json`、SQLite 3.45+ `JSONB`、MongoDB `BSON`），避免退回每次解析纯文本 `TEXT`/`VARCHAR`。
3. **局部更新防误删**：并发修改 JSON 单一路径时使用原地或路径级原子修改（如 PostgreSQL `jsonb_set_lax`、MySQL `JSON_SET`、Oracle `JSON_TRANSFORM`、SQL Server 2025 `.modify()`、MongoDB `$set: { 'a.b': v }`），避免客户端“读出整段 JSON → 应用层改字段 → 全量覆写”造成并发更新丢失。

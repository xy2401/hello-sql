# 模糊匹配、正则与全文检索（含 CJK 分词）

字符串模糊匹配能否命中索引、正则是否感知排序规则，以及中文（CJK）无空格分词的配置方式，是各数据库差异最大、最容易引发全表扫描雪崩的区域。

## 1. 前缀 `LIKE`、子串 `%abc%` 与正则索引规则

- **PostgreSQL / TimescaleDB**：在非 `C` 排序规则（如 `en_US.UTF-8`）下，前缀 `LIKE 'abc%'` **不走默认 B-tree**，必须建 `varchar_pattern_ops` / `text_pattern_ops` 索引；任意子串 `%abc%` 与正则 `~` 需装 `pg_trgm` 并建 `gin_trgm_ops` 索引。
- **MySQL 8.4 / MariaDB / Oracle**：左前缀 `LIKE 'abc%'` 可走 B+Tree / B-tree；`REGEXP_LIKE` 默认不走普通索引（Oracle 需配合函数索引或全文索引）。
- **SQLite**：因 `LIKE` 默认对 ASCII 大小写不敏感，左前缀 `LIKE 'abc%'` 仅在列或索引显式声明 `COLLATE NOCASE` 时才能命中 B-tree。
- **SQL Server**：左前缀 `LIKE 'abc%'` 走索引；**SQL Server 2025 原生 `REGEXP_LIKE` 默认始终区分大小写**（不跟随列的 `CI` 排序规则，忽略大小写须显式传 `'i'` 标志）。
- **DuckDB**：向量化字符串扫描速度极高（`prefix()` / `contains()` / `ILIKE` / `regexp_matches()`）。
- **ClickHouse**：`NOT ILIKE` 与否定正则**不走跳数索引**。
- **MongoDB**：**`$regex` 完全不感知集合或索引的 Collation**；只有区分大小写且带左锚定 `^` 的 `/^abc/` 才能走 B-tree 区间扫描。
- **Elasticsearch / OpenSearch**：高基数日志或路径的前导通配 `*abc*` 与正则检索，严禁在普通 `keyword` 字段上硬扫，应映射专用 `"type": "wildcard"` 字段（底层 3-gram + 二值校验）。

---

## 2. 内置全文检索与中文（CJK）分词红线

关系型与通用数据库的内置全文索引大多默认按空白字符切词，处理中文时必须特别配置：

- **MySQL 8.4 / MariaDB**：InnoDB `FULLTEXT` 索引处理中文**必须显式声明 `WITH PARSER ngram`**（默认 `ngram_token_size = 2`）；修改分词长度须重启实例并重建索引，且新增数据**仅在事务提交后**才对全文索引可见。
- **PostgreSQL**：内置 `tsvector` + `tsquery` 配 GIN 索引按空白切词；中文全文需安装 `pg_jieba` / `zhparser` 扩展，或改用 `pg_trgm` 三元组匹配。
- **SQLite**：使用虚拟表扩展 **FTS5**；无外置中文分词器时配置 `tokenize = 'trigram'` 即可加速任意 **≥3 字符**的中文子串 `LIKE` / `GLOB` / `MATCH`（**<3 字词项会回退全表扫描**）。
- **Oracle Text**：使用 `INDEXTYPE IS CTXSYS.CONTEXT`，中文首选 **`CHINESE_LEXER`**（或 `CHINESE_VGRAM_LEXER`），多语种混合用 `WORLD_LEXER`；**默认提交后不自动刷新倒排表**，必须配置 `SYNC (ON COMMIT)` 或定时调用 `CTX_DDL.SYNC_INDEX`。
- **SQL Server Full-Text Search**：要求基表拥有单列、非空、唯一的 `KEY INDEX`，每表限建 1 个全文索引，后台异步填充（非事务强同步），且不支持前导通配 `'*abc'`。
- **ClickHouse**：**26.2+ 倒排 `text` 索引正式 GA**（替代逐步弃用的 `ngrambf_v1` / `tokenbf_v1` 布隆跳数索引），配合 `hasAllTokens(col, '...')` / `hasAnyTokens` 实现词项级精准剪枝。
- **DuckDB**：官方 `fts` 扩展基于宏构建 BM25 倒排表，适合静态或批次刷新的分析数据集。
- **MongoDB**：传统 `$text` 每集合限 1 个且不支持中文细粒度分词；官方主推基于 Apache Lucene 的 **`$search`（MongoDB Search）**，现已同时覆盖 Atlas 与自托管社区版。
- **Elasticsearch / OpenSearch**：全文检索映射 `"type": "text"`（中文配 `ik_max_word` / `ik_smart` 或 `smartcn`）并用 `match` / `multi_match` 计算 BM25；**不参与打分的精确状态/租户条件必须放进 `bool.filter` 查 `keyword`**，以复用 Roaring Bitmap 缓存并跳过打分计算。

::: code-group
```sql [PostgreSQL (pg_trgm 子串加速)]
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_articles_title_trgm ON articles USING GIN (title gin_trgm_ops);

SELECT id, title FROM articles WHERE title ILIKE '%分桶%';
```

```sql [MySQL 8.4 (ngram 中文全文)]
CREATE FULLTEXT INDEX ft_articles_body ON articles (title, body) WITH PARSER ngram;

SELECT id, title
FROM articles
WHERE MATCH(title, body) AGAINST('游标分页' IN NATURAL LANGUAGE MODE);
```

```sql [SQLite (FTS5 trigram)]
CREATE VIRTUAL TABLE articles_fts USING fts5(title, body, tokenize = 'trigram');

SELECT title FROM articles_fts WHERE articles_fts MATCH '执行计划';
```

```json [Elasticsearch (bool.filter + BM25)]
{
  "query": {
    "bool": {
      "filter": [
        { "term": { "tenant_id": "t_1001" } },
        { "term": { "status": "published" } }
      ],
      "must": [
        { "match": { "content": "分布式事务" } }
      ]
    }
  }
}
```
:::

## 各库专章与延伸阅读

底层索引结构详见 [索引、搜索与 JSON](/matrix/indexes-json)。

<div class="db-chapter-links">
  <a href="/products/postgresql/syntax/queries#text"><DatabaseLogo id="postgresql" :size="20" /><span>PostgreSQL</span></a>
  <a href="/products/mysql/syntax/queries#text"><DatabaseLogo id="mysql" :size="20" /><span>MySQL</span></a>
  <a href="/products/mariadb/syntax/queries#text"><DatabaseLogo id="mariadb" :size="20" /><span>MariaDB</span></a>
  <a href="/products/sqlite/syntax/queries#text"><DatabaseLogo id="sqlite" :size="20" /><span>SQLite</span></a>
  <a href="/products/duckdb/syntax/queries#text"><DatabaseLogo id="duckdb" :size="20" /><span>DuckDB</span></a>
  <a href="/products/mssqlserver/syntax/queries#text"><DatabaseLogo id="sql-server" :size="20" /><span>SQL Server</span></a>
  <a href="/products/oracle/syntax/queries#text"><DatabaseLogo id="oracle" :size="20" /><span>Oracle</span></a>
  <a href="/products/clickhouse/syntax/queries#text"><DatabaseLogo id="clickhouse" :size="20" /><span>ClickHouse</span></a>
  <a href="/products/mongodb/syntax/queries#text"><DatabaseLogo id="mongodb" :size="20" /><span>MongoDB 正则与全文</span></a>
  <a href="/products/elasticsearch/syntax/queries#text"><DatabaseLogo id="elasticsearch" :size="20" /><span>Elasticsearch</span></a>
</div>

import { sharedThemeLabels } from './shared-ui';
import { defineConfig } from 'vitepress';
import { splitDuckDbWasm } from './plugins/splitDuckDbWasm';
import { watchVectorEvidence } from './plugins/watchVectorEvidence';
import { allDatabases, handbookEntries, productGroups } from './theme/data/databaseNavigation';
import { findManual } from './theme/data/additions';
import { vectorProducts } from './theme/data/vectorProducts';
import { lessons } from './theme/data/lessonExamples';

function databaseNavLink({ name, href }: typeof handbookEntries[number]) {
  return { text: name, link: href, activeMatch: `^${href}` };
}

const featuredDatabaseIds = new Set(['postgresql', 'mongodb', 'redis']);
const featuredDatabases = handbookEntries.filter(database => featuredDatabaseIds.has(database.id));
const databaseNavGroups = productGroups.map(({ title, items }) => ({
  text: title,
  items: items.map(databaseNavLink),
}));

function markProductPage(pageData: any) {
  if (!pageData.relativePath.startsWith('products/')) return;
  const pageClasses = String(pageData.frontmatter.pageClass ?? '').split(/\s+/).filter(Boolean);
  pageData.frontmatter.pageClass = [...new Set([...pageClasses, 'product-doc-page'])].join(' ');
}

const databaseVersionItems = {
  'indexeddb': [
    { text: "IndexedDB 3.0 规范草案", link: '/products/indexeddb/version/indexeddb-3.0' },
    { text: "IndexedDB 2.0 W3C 推荐标准", link: '/products/indexeddb/version/indexeddb-2.0-w3c' },
  ],
  'cassandra': [
    { text: "Cassandra 5.0", link: '/products/cassandra/version/cassandra-5.0' },
    { text: "Cassandra 4.1", link: '/products/cassandra/version/cassandra-4.1' },
    { text: "Cassandra 4.0", link: '/products/cassandra/version/cassandra-4.0' },
    { text: "Cassandra 3.11", link: '/products/cassandra/version/cassandra-3.11' },
  ],
  'clickhouse': [
    { text: "ClickHouse 26.3 LTS", link: '/products/clickhouse/version/clickhouse-26.3' },
    { text: "ClickHouse 24.8 LTS", link: '/products/clickhouse/version/clickhouse-24.8' },
    { text: "ClickHouse 24.3 LTS", link: '/products/clickhouse/version/clickhouse-24.3' },
    { text: "ClickHouse 23.8 LTS", link: '/products/clickhouse/version/clickhouse-23.8' },
    { text: "ClickHouse 22.8 LTS", link: '/products/clickhouse/version/clickhouse-22.8' },
  ],
  'cockroachdb': [
    { text: "CockroachDB v26.1", link: '/products/cockroachdb/version/cockroachdb-v26.1' },
    { text: "CockroachDB v24.1", link: '/products/cockroachdb/version/cockroachdb-v24.1' },
    { text: "CockroachDB v23.2", link: '/products/cockroachdb/version/cockroachdb-v23.2' },
    { text: "CockroachDB v22.2", link: '/products/cockroachdb/version/cockroachdb-v22.2' },
  ],
  'couchdb': [
    { text: "CouchDB 3.5", link: '/products/couchdb/version/couchdb-3.5' },
    { text: "CouchDB 3.3", link: '/products/couchdb/version/couchdb-3.3' },
    { text: "CouchDB 3.0", link: '/products/couchdb/version/couchdb-3.0' },
    { text: "CouchDB 2.0", link: '/products/couchdb/version/couchdb-2.0' },
  ],
  'duckdb': [
    { text: "DuckDB 1.5", link: '/products/duckdb/version/duckdb-1.5' },
    { text: "DuckDB 1.4 LTS", link: '/products/duckdb/version/duckdb-1.4' },
    { text: "DuckDB 1.1", link: '/products/duckdb/version/duckdb-1.1' },
    { text: "DuckDB 1.0", link: '/products/duckdb/version/duckdb-1.0' },
    { text: "DuckDB 0.10", link: '/products/duckdb/version/duckdb-0.10' },
    { text: "DuckDB 0.9", link: '/products/duckdb/version/duckdb-0.9' },
  ],
  'elasticsearch': [
    { text: "Elasticsearch 9.0", link: '/products/elasticsearch/version/elasticsearch-9.0' },
    { text: "Elasticsearch 8.15", link: '/products/elasticsearch/version/elasticsearch-8.15' },
    { text: "Elasticsearch 8.0", link: '/products/elasticsearch/version/elasticsearch-8.0' },
    { text: "Elasticsearch 7.17", link: '/products/elasticsearch/version/elasticsearch-7.17' },
    { text: "Elasticsearch 7.0", link: '/products/elasticsearch/version/elasticsearch-7.0' },
    { text: "Elasticsearch 6.0", link: '/products/elasticsearch/version/elasticsearch-6.0' },
  ],
  'influxdb': [
    { text: "InfluxDB 3 Core 3.11", link: '/products/influxdb/version/influxdb-3.11' },
    { text: "InfluxDB 3.0 (IOx)", link: '/products/influxdb/version/influxdb-3.0' },
    { text: "InfluxDB 2.0", link: '/products/influxdb/version/influxdb-2.0' },
    { text: "InfluxDB 1.8", link: '/products/influxdb/version/influxdb-1.8' },
  ],
  'mariadb': [
    { text: "MariaDB 11.8 LTS", link: '/products/mariadb/version/mariadb-11.8' },
    { text: "MariaDB 12.0 Rolling", link: '/products/mariadb/version/mariadb-12.0-rolling' },
    { text: "MariaDB 11.4 LTS", link: '/products/mariadb/version/mariadb-11.4' },
    { text: "MariaDB 10.11 LTS", link: '/products/mariadb/version/mariadb-10.11' },
    { text: "MariaDB 10.6 LTS", link: '/products/mariadb/version/mariadb-10.6' },
    { text: "MariaDB 10.5", link: '/products/mariadb/version/mariadb-10.5' },
  ],
  'mongodb': [
    { text: "MongoDB 8.2", link: '/products/mongodb/version/mongodb-8.2' },
    { text: "MongoDB 8.0", link: '/products/mongodb/version/mongodb-8.0' },
    { text: "MongoDB 7.0", link: '/products/mongodb/version/mongodb-7.0' },
    { text: "MongoDB 6.0", link: '/products/mongodb/version/mongodb-6.0' },
    { text: "MongoDB 5.0", link: '/products/mongodb/version/mongodb-5.0' },
    { text: "MongoDB 4.4", link: '/products/mongodb/version/mongodb-4.4' },
    { text: "MongoDB 4.2", link: '/products/mongodb/version/mongodb-4.2' },
    { text: "MongoDB 4.0", link: '/products/mongodb/version/mongodb-4.0' },
  ],
  'mssqlserver': [
    { text: "SQL Server 2025（17.x）", link: '/products/mssqlserver/version/sql-server-2025' },
    { text: "SQL Server 2022", link: '/products/mssqlserver/version/sql-server-2022' },
    { text: "SQL Server 2019", link: '/products/mssqlserver/version/sql-server-2019' },
    { text: "SQL Server 2017", link: '/products/mssqlserver/version/sql-server-2017' },
    { text: "SQL Server 2016", link: '/products/mssqlserver/version/sql-server-2016' },
  ],
  'mysql': [
    { text: "MySQL 9.x Innovation", link: '/products/mysql/version/mysql-9.x-innovation' },
    { text: "MySQL 8.4 LTS", link: '/products/mysql/version/mysql-8.4' },
    { text: "MySQL 8.0", link: '/products/mysql/version/mysql-8.0' },
    { text: "MySQL 5.7", link: '/products/mysql/version/mysql-5.7' },
    { text: "MySQL 5.6", link: '/products/mysql/version/mysql-5.6' },
  ],
  'neo4j': [
    { text: "Neo4j 2026.07", link: '/products/neo4j/version/neo4j-2026.07' },
    { text: "Neo4j 5.23", link: '/products/neo4j/version/neo4j-5.23' },
    { text: "Neo4j 5.0", link: '/products/neo4j/version/neo4j-5.0' },
    { text: "Neo4j 4.4 LTS", link: '/products/neo4j/version/neo4j-4.4' },
    { text: "Neo4j 4.0", link: '/products/neo4j/version/neo4j-4.0' },
  ],
  'opensearch': [
    { text: "OpenSearch 3.0", link: '/products/opensearch/version/opensearch-3.0' },
    { text: "OpenSearch 2.17", link: '/products/opensearch/version/opensearch-2.17' },
    { text: "OpenSearch 2.0", link: '/products/opensearch/version/opensearch-2.0' },
    { text: "OpenSearch 1.0", link: '/products/opensearch/version/opensearch-1.0' },
  ],
  'oracle': [
    { text: "Oracle AI Database 26ai", link: '/products/oracle/version/oracle-ai-database-26ai' },
    { text: "Oracle Database 23ai", link: '/products/oracle/version/oracle-database-23ai' },
    { text: "Oracle Database 21c", link: '/products/oracle/version/oracle-database-21c' },
    { text: "Oracle Database 19c", link: '/products/oracle/version/oracle-database-19c' },
    { text: "Oracle Database 12c R2", link: '/products/oracle/version/oracle-database-12c-r2' },
  ],
  'postgresql': [
    { text: "PostgreSQL 18", link: '/products/postgresql/version/postgresql-18' },
    { text: "PostgreSQL 17", link: '/products/postgresql/version/postgresql-17' },
    { text: "PostgreSQL 16", link: '/products/postgresql/version/postgresql-16' },
    { text: "PostgreSQL 15", link: '/products/postgresql/version/postgresql-15' },
    { text: "PostgreSQL 14", link: '/products/postgresql/version/postgresql-14' },
    { text: "PostgreSQL 13", link: '/products/postgresql/version/postgresql-13' },
    { text: "PostgreSQL 12", link: '/products/postgresql/version/postgresql-12' },
  ],
  'redis': [
    { text: "Redis 8.10", link: '/products/redis/version/redis-8.10' },
    { text: "Redis 8.0", link: '/products/redis/version/redis-8.0' },
    { text: "Redis 7.4", link: '/products/redis/version/redis-7.4' },
    { text: "Redis 7.2", link: '/products/redis/version/redis-7.2' },
    { text: "Redis 7.0", link: '/products/redis/version/redis-7.0' },
    { text: "Redis 6.2", link: '/products/redis/version/redis-6.2' },
    { text: "Redis 6.0", link: '/products/redis/version/redis-6.0' },
    { text: "Redis 5.0", link: '/products/redis/version/redis-5.0' },
  ],
  'scylladb': [
    { text: "ScyllaDB 2026.2", link: '/products/scylladb/version/scylladb-2026.2' },
    { text: "ScyllaDB 2026.1 LTS", link: '/products/scylladb/version/scylladb-2026.1' },
    { text: "ScyllaDB 6.0", link: '/products/scylladb/version/scylladb-6.0' },
    { text: "ScyllaDB 5.4", link: '/products/scylladb/version/scylladb-5.4' },
    { text: "ScyllaDB 5.0", link: '/products/scylladb/version/scylladb-5.0' },
  ],
  'sqlite': [
    { text: "SQLite 3.53", link: '/products/sqlite/version/sqlite-3.53' },
    { text: "SQLite 3.46", link: '/products/sqlite/version/sqlite-3.46' },
    { text: "SQLite 3.45", link: '/products/sqlite/version/sqlite-3.45' },
    { text: "SQLite 3.38", link: '/products/sqlite/version/sqlite-3.38' },
    { text: "SQLite 3.37", link: '/products/sqlite/version/sqlite-3.37' },
    { text: "SQLite 3.35", link: '/products/sqlite/version/sqlite-3.35' },
  ],
  'tidb': [
    { text: "TiDB 8.5 LTS", link: '/products/tidb/version/tidb-8.5' },
    { text: "TiDB 8.1 LTS", link: '/products/tidb/version/tidb-8.1' },
    { text: "TiDB 7.5 LTS", link: '/products/tidb/version/tidb-7.5' },
    { text: "TiDB 7.1 LTS", link: '/products/tidb/version/tidb-7.1' },
    { text: "TiDB 6.5 LTS", link: '/products/tidb/version/tidb-6.5' },
  ],
  'timescaledb': [
    { text: "TimescaleDB 2.27", link: '/products/timescaledb/version/timescaledb-2.27' },
    { text: "TimescaleDB 2.16", link: '/products/timescaledb/version/timescaledb-2.16' },
    { text: "TimescaleDB 2.13", link: '/products/timescaledb/version/timescaledb-2.13' },
    { text: "TimescaleDB 2.0", link: '/products/timescaledb/version/timescaledb-2.0' },
  ],
  'valkey': [
    { text: "Valkey 9.1", link: '/products/valkey/version/valkey-9.1' },
    { text: "Valkey 8.0", link: '/products/valkey/version/valkey-8.0' },
    { text: "Valkey 7.2", link: '/products/valkey/version/valkey-7.2' },
  ],
};

function syntaxSidebarGroup(link: string) {
  return {
    text: '常用查询语法',
    link: `${link}/syntax/`,
    collapsed: false,
    items: [
      { text: '常用查询（R）', link: `${link}/syntax/queries` },
      { text: '新增、更新与删除（CUD）', link: `${link}/syntax/writes` },
      { text: '聚合、分桶与窗口', link: `${link}/syntax/analytics` },
      { text: '执行计划与调优', link: `${link}/syntax/explain` },
    ],
  };
}
const sqlSampleOpsDatabaseIds = new Set([
  'postgresql',
  'mysql',
  'mariadb',
  'sqlite',
  'sql-server',
  'oracle',
  'duckdb',
  'clickhouse',
  'timescaledb',
  'elasticsearch',
  'tidb',
  'cockroachdb',
  'opensearch',
  'couchdb',
  'neo4j',
  'influxdb',
  'redis',
  'valkey',
  'cassandra',
  'scylladb',
]);

function vectorLessons(id: string, productLink: string) {
  if (!vectorProducts.some(product => product.id === id)) return [];
  const link = productLink + '/vectors';
  return [{
    text: '向量存储与检索', link, collapsed: true,
    items: [
      { text: '类型与版本', link: link + '#storage' },
      { text: '写入与查询', link: link + '#query' },
      { text: '距离与排序', link: link + '#distance' },
      { text: '索引与执行计划', link: link + '#index' },
      { text: '过滤与混合检索', link: link + '#hybrid' },
      { text: '电影检索与验证', link: link + '#movies' },
    ],
  }];
}

function databaseProductSidebar(id: string, name: string, link: string) {
  const manual = findManual(id);
  if (manual) return [{
    text: name,
    items: [
      { text: '概览', link: `${link}/` },
      { text: '安装与切换', link: `${link}/install` },
      { text: '连接与执行', link: `${link}/cli` },
      { text: '核心知识', link: `${link}/core-concepts` },
      { text: '语法与示例', link: `${link}/syntax/` },
      ...vectorLessons(id, link),
      { text: '版本演进', link: `${link}/version/`, collapsed: false, items: [
        { text: manual.release.title, link: `${link}/version/${manual.release.slug}` },
      ] },
    ],
  }];
  const versionKey = (id === 'sql-server' ? 'mssqlserver' : id) as keyof typeof databaseVersionItems;
  return [
    {
      text: name,
      items: [
        { text: '概览', link: `${link}/` },
        { text: '安装与切换', link: `${link}/install` },
        { text: '连接与执行', link: `${link}/cli` },
        { text: '核心知识', link: `${link}/core-concepts` },
        syntaxSidebarGroup(link),
        ...vectorLessons(id, link),
        ...(sqlSampleOpsDatabaseIds.has(id) ? [
          { text: '示例数据操作', link: `${link}/sample-data-ops` },
        ] : []),
        ...(id === 'mongodb' ? [
          { text: '示例数据', link: `${link}/sample-data` },
          { text: '示例数据操作', link: `${link}/sample-data-ops` },
          { text: '容器内命令', link: `${link}/docker-commands` },
          { text: '命令示例与结果', link: `${link}/docker-command-ops` },
        ] : []),
        { text: '版本演进', link: `${link}/version/`, collapsed: false, items: databaseVersionItems[versionKey] },
        { text: id === 'mongodb' ? '历史 Docker 证据' : 'Docker 验证', link: `${link}/docker-tooling` },
      ],
    },
  ];
}

const databaseProductSidebars = Object.fromEntries(
  allDatabases.filter(db => db.id !== 'indexeddb')
    .map(({ id, name, link }) => [`${link}/`, databaseProductSidebar(id, name, link)]),
);

const base = process.env.DOCS_BASE || '/';

export default defineConfig({
  lang: 'zh-CN',
  base,
  title: 'Hello SQL',
  titleTemplate: ':title | SQL 与数据库手册',
  description: '在浏览器学习 SQL、练习业务查询，比较数据库能力与实测结果。',
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ['meta', { name: 'theme-color', content: '#0f766e' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}favicon.svg` }],
  ],
  vite: {
    plugins: [splitDuckDbWasm(), watchVectorEvidence(vectorProducts.map(item => item.slug))],
    optimizeDeps: {
      exclude: ['@surrealdb/wasm', '@sqlite.org/sqlite-wasm', '@duckdb/duckdb-wasm', '@electric-sql/pglite'],
    },
    worker: { format: 'es' },
  },
  transformPageData: markProductPage,
  themeConfig: {
    ...sharedThemeLabels,
    logo: '/favicon.svg',
    siteTitle: 'Hello SQL',
    outline: { level: [2, 3], label: '本页目录' },
    lastUpdated: { text: '最后更新' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    nav: [
      ...featuredDatabases.map(databaseNavLink),
      {
        text: '📦 数据库分类',
        items: databaseNavGroups,
        activeMatch: '^/products/',
      },
      { text: '🧪 实验台', link: '/playground/', activeMatch: '^/playground/' },
      { text: '⚖️ 对比矩阵', link: '/matrix/', activeMatch: '^/matrix/' },
      {
        text: '📚 参考资料',
        link: '/reference/',
        activeMatch: '^/reference/',
      },
    ],
    sidebar: {
      '/reference/learn/': [
        { text: '📘 SQL 教程', link: '/reference/learn/' },
        ...[
          { text: '读懂一张表', start: 0, end: 7 },
          { text: '连接与统计', start: 7, end: 13 },
          { text: '把查询用到业务里', start: 13, end: lessons.length },
        ].map(({ text, start, end }) => ({
          text, collapsed: false,
          items: lessons.slice(start, end).map(({ id, title }, index) => ({
            text: `${String(start + index + 1).padStart(2, '0')}  ${title}`, link: `/reference/learn/${id}`,
          })),
        })),
      ],
      '/reference/internals/': [{ text: '🧩 数据库原理', items: [
        { text: '查询执行过程', link: '/reference/internals/' },
        { text: '连接如何配对', link: '/reference/internals/joins' },
        { text: 'B+ 树与范围检索', link: '/reference/internals/indexes' },
        { text: '事务、MVCC 与行锁', link: '/reference/internals/transactions' },
      ] }],
      '/reference/datasets/': [{ text: '🗃️ 数据集', items: [
        { text: '电商数据字典', link: '/reference/datasets/' },
        { text: '员工与仓储', link: '/reference/datasets/operations' },
        { text: '六个业务小案例', link: '/reference/datasets/more' },
      ] }],
      ...databaseProductSidebars,
      '/products/': [
        {
          text: '🗂️ 全部数据库',
          items: [{ text: '总览', link: '/products/' }],
        },
      ],
      '/products/indexeddb/': [{
        text: 'IndexedDB',
        items: [
          { text: '总览', link: '/products/indexeddb/' },
          { text: '安装与切换', link: '/products/indexeddb/install' },
          { text: '调用与调试', link: '/products/indexeddb/cli' },
          { text: '核心知识', link: '/products/indexeddb/core-concepts' },
          {
            text: '索引与事务操作', link: '/products/indexeddb/syntax/', collapsed: false,
            items: [
              { text: '索引查询与游标分页', link: '/products/indexeddb/syntax/queries' },
              { text: '事务写入与删除', link: '/products/indexeddb/syntax/writes' },
              { text: '聚合、关联与排序', link: '/products/indexeddb/syntax/analytics' },
              { text: '性能与配额诊断', link: '/products/indexeddb/syntax/explain' },
            ],
          },
          { text: '示例数据操作', link: '/products/indexeddb/sample-data-ops' },
          { text: '离线、本地优先与同步', link: '/products/indexeddb/local-first' },
          { text: '规范演进', link: '/products/indexeddb/version/', collapsed: false, items: databaseVersionItems.indexeddb },
        ],
      }],
      '/products/wasm/': [{
        text: '*-WASM',
        items: [
          { text: '总览', link: '/products/wasm/' },
          { text: 'SQLite WASM', link: '/products/wasm/sqlite' },
          { text: 'DuckDB-Wasm', link: '/products/wasm/duckdb' },
          { text: 'PGlite · PostgreSQL', link: '/products/wasm/pglite' },
          { text: 'SurrealDB WASM', link: '/products/wasm/surrealdb' },
          { text: 'OPFS 与存储配额', link: '/products/wasm/opfs' },
          { text: '运行环境与版本', link: '/products/wasm/version/', collapsed: false, items: [
            { text: 'OPFS 与同步访问句柄', link: '/products/wasm/version/opfs-syncaccesshandle' },
          ] },
        ],
      }],
      '/reference/': [{ text: '📚 参考资料', link: '/reference/', items: [
        { text: '📘 SQL 教程', link: '/reference/learn/' },
        { text: '✍️ 在线练习', link: '/reference/exercises/' },
        { text: '🔎 查询案例库', link: '/reference/examples/' },
        { text: '🧩 数据库原理', link: '/reference/internals/' },
        { text: '🗃️ 数据集', link: '/reference/datasets/' },
        { text: '💼 业务实战', link: '/reference/projects/' },
        { text: '🧭 数据库选型', link: '/reference/selection/' },
        { text: '🗂️ 全部数据库', link: '/products/' },
        { text: '🔗 SurrealDB 记录与关联', link: '/reference/surrealdb' },
      ] }],
      '/playground/': [{ text: '🧪 实验台', items: [
        { text: '🧪 实验台', link: '/playground/' },
        { text: 'SQLite WASM', link: '/playground/sqlite' },
        { text: 'DuckDB-Wasm', link: '/playground/duckdb' },
        { text: 'PGlite / PostgreSQL', link: '/playground/pglite' },
        { text: 'SurrealDB WASM', link: '/playground/surrealdb' },
        { text: 'IndexedDB', link: '/playground/indexeddb' },
        { text: 'WASM 成熟度目录', link: '/playground/catalog' },
      ] }],
      '/matrix/': [{ text: '⚖️ 对比矩阵', items: [
        { text: '⚖️ 对比矩阵', link: '/matrix/' },
        { text: '三种引擎实测', link: '/matrix/compare' },
        { text: '向量检索与过滤', link: '/matrix/vector' },
        { text: '向量能力与版本', link: '/matrix/vector-support' },
        { text: '向量查询与混合检索', link: '/matrix/vector-queries' },
        { text: '电影检索实测', link: '/matrix/vector-benchmark' },
        { text: '分析与分布式 SQL', link: '/matrix/architecture' },
        {
          text: 'SQL 方言与查询能力',
          link: '/matrix/sql-dialects/',
          collapsed: false,
          items: [
            { text: '筛选、空值与游标分页', link: '/matrix/sql-dialects/pagination' },
            { text: '聚合、去重与区间分桶', link: '/matrix/sql-dialects/aggregation' },
            { text: '关联与递归 CTE', link: '/matrix/sql-dialects/joins-cte' },
            { text: '窗口函数与分组 Top-N', link: '/matrix/sql-dialects/window-topn' },
            { text: 'JSON 与数组匹配', link: '/matrix/sql-dialects/json-arrays' },
            { text: '幂等写入与返回行', link: '/matrix/sql-dialects/upsert' },
            { text: '模糊匹配与全文检索', link: '/matrix/sql-dialects/text-search' },
            { text: '执行计划与调优红线', link: '/matrix/sql-dialects/explain' },
          ],
        },
        { text: '事务与一致性', link: '/matrix/transactions' },
        { text: '索引、搜索与 JSON', link: '/matrix/indexes-json' },
        { text: '扩展、复制与分片', link: '/matrix/scaling' },
        { text: '浏览器与 WASM 能力', link: '/matrix/browser-wasm' },
        { text: '连接串与驱动', link: '/matrix/connection-strings' },
        { text: 'Docker 与 CLI', link: '/matrix/docker-tools' },
      ] }],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/xy2401/hello-sql' }],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2026 Hello SQL',
    },
  },
});

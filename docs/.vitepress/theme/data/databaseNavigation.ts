import type { DatabaseBrandId } from './databaseBranding';
import { manualList } from './additions';

export interface DatabaseNavigationItem {
  id: DatabaseBrandId;
  name: string;
  link: string;
}

// Only products with imported sample datasets and Docker evidence entries.
export const recordedDatabases = [
  { id: 'postgresql', name: 'PostgreSQL', link: '/products/postgresql' },
  { id: 'mysql', name: 'MySQL', link: '/products/mysql' },
  { id: 'mariadb', name: 'MariaDB', link: '/products/mariadb' },
  { id: 'sqlite', name: 'SQLite', link: '/products/sqlite' },
  { id: 'sql-server', name: 'SQL Server', link: '/products/mssqlserver' },
  { id: 'oracle', name: 'Oracle Database', link: '/products/oracle' },
  { id: 'duckdb', name: 'DuckDB', link: '/products/duckdb' },
  { id: 'clickhouse', name: 'ClickHouse', link: '/products/clickhouse' },
  { id: 'tidb', name: 'TiDB', link: '/products/tidb' },
  { id: 'cockroachdb', name: 'CockroachDB', link: '/products/cockroachdb' },
  { id: 'mongodb', name: 'MongoDB', link: '/products/mongodb' },
  { id: 'couchdb', name: 'Apache CouchDB', link: '/products/couchdb' },
  { id: 'redis', name: 'Redis', link: '/products/redis' },
  { id: 'valkey', name: 'Valkey', link: '/products/valkey' },
  { id: 'cassandra', name: 'Apache Cassandra', link: '/products/cassandra' },
  { id: 'scylladb', name: 'ScyllaDB', link: '/products/scylladb' },
  { id: 'elasticsearch', name: 'Elasticsearch', link: '/products/elasticsearch' },
  { id: 'opensearch', name: 'OpenSearch', link: '/products/opensearch' },
  { id: 'neo4j', name: 'Neo4j', link: '/products/neo4j' },
  { id: 'influxdb', name: 'InfluxDB', link: '/products/influxdb' },
  { id: 'timescaledb', name: 'TimescaleDB', link: '/products/timescaledb' },
  // Keep the recorded evidence key for demos/browser and sample-data/browser.json.
  { id: 'indexeddb', name: 'IndexedDB', link: '/products/indexeddb', evidenceId: 'browser' },
] as const satisfies readonly (DatabaseNavigationItem & { evidenceId?: string })[];

export function sampleDataKey(db: typeof recordedDatabases[number]) {
  return 'evidenceId' in db ? db.evidenceId : db.link.split('/').pop()!;
}

export const allDatabases: readonly DatabaseNavigationItem[] = [
  ...recordedDatabases,
  ...manualList.map(({ profile: { id, name } }) => ({ id, name, link: '/products/' + id })),
];

// WASM collects multiple engines and has no database profile or recorded dataset of its own.
export const handbookEntries = [
  ...allDatabases.map(({ id, name, link }) => ({ id, name, href: `${link}/` })),
  { id: 'wasm' as const, name: '*-WASM', href: '/products/wasm/' },
];

// Each handbook has one primary entry. Secondary capabilities remain searchable in the catalog.
const categories = [
  { title: '通用关系型', ids: ['postgresql', 'mysql', 'mariadb', 'oracle', 'sql-server', 'firebird'] },
  { title: '嵌入式关系型', ids: ['sqlite', 'h2', 'hsqldb'] },
  { title: '分布式 SQL', ids: ['oceanbase', 'yugabytedb', 'tidb', 'cockroachdb'] },
  { title: '分析型数据库', ids: ['doris', 'starrocks', 'duckdb', 'clickhouse'] },
  { title: '时序数据库', ids: ['iotdb', 'influxdb', 'timescaledb'] },
  { title: '全文搜索引擎', ids: ['elasticsearch', 'opensearch'] },
  { title: '向量数据库', ids: ['milvus', 'qdrant'] },
  { title: '键值存储', ids: ['redis', 'valkey', 'rocksdb', 'leveldb'] },
  { title: '宽列数据库', ids: ['hbase', 'cassandra', 'scylladb'] },
  { title: '文档数据库', ids: ['mongodb', 'couchdb'] },
  { title: '图数据库', ids: ['neo4j'] },
  { title: '多模型数据库', ids: ['surrealdb'] },
  { title: '浏览器存储', ids: ['indexeddb', 'wasm'] },
] as const satisfies readonly { title: string; ids: readonly DatabaseBrandId[] }[];

export const productGroups = categories.map(({ title, ids }) => ({
  title, items: ids.map(id => handbookEntries.find(entry => entry.id === id)!),
}));

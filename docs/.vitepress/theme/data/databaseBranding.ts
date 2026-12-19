export const databaseBrands = {
  doris: { name: 'Apache Doris', assetId: 'doris' },
  starrocks: { name: 'StarRocks', assetId: 'starrocks' },
  oceanbase: { name: 'OceanBase', assetId: 'oceanbase' },
  yugabytedb: { name: 'YugabyteDB', assetId: 'yugabytedb' },
  h2: { name: 'H2', assetId: 'h2' },
  hsqldb: { name: 'HSQLDB', assetId: 'hsqldb' },
  firebird: { name: 'Firebird', assetId: 'firebird' },
  milvus: { name: 'Milvus', assetId: 'milvus' },
  qdrant: { name: 'Qdrant', assetId: 'qdrant' },
  iotdb: { name: 'Apache IoTDB', assetId: 'iotdb' },
  hbase: { name: 'Apache HBase', assetId: 'hbase' },
  rocksdb: { name: 'RocksDB', assetId: 'rocksdb' },
  leveldb: { name: 'LevelDB', assetId: 'leveldb' },
  postgresql: { name: 'PostgreSQL', assetId: 'postgresql' },
  mysql: { name: 'MySQL', assetId: 'mysql' },
  mariadb: { name: 'MariaDB', assetId: 'mariadb' },
  sqlite: { name: 'SQLite', assetId: 'sqlite' },
  'sql-server': { name: 'Microsoft SQL Server', assetId: 'sql-server' },
  oracle: { name: 'Oracle Database', assetId: 'oracle' },
  duckdb: { name: 'DuckDB', assetId: 'duckdb' },
  clickhouse: { name: 'ClickHouse', assetId: 'clickhouse' },
  tidb: { name: 'TiDB', assetId: 'tidb' },
  cockroachdb: { name: 'CockroachDB', assetId: 'cockroachdb' },
  mongodb: { name: 'MongoDB', assetId: 'mongodb' },
  couchdb: { name: 'Apache CouchDB', assetId: 'couchdb' },
  redis: { name: 'Redis', assetId: 'redis' },
  valkey: { name: 'Valkey', assetId: 'valkey' },
  cassandra: { name: 'Apache Cassandra', assetId: 'cassandra' },
  scylladb: { name: 'ScyllaDB', assetId: 'scylladb' },
  elasticsearch: { name: 'Elasticsearch', assetId: 'elasticsearch' },
  opensearch: { name: 'OpenSearch', assetId: 'opensearch' },
  neo4j: { name: 'Neo4j', assetId: 'neo4j' },
  influxdb: { name: 'InfluxDB', assetId: 'influxdb' },
  timescaledb: { name: 'TimescaleDB', assetId: 'timescaledb' },
  pglite: { name: 'PGlite', assetId: 'postgresql' },
  surrealdb: { name: 'SurrealDB', assetId: 'surrealdb' },
  indexeddb: { name: 'IndexedDB', assetId: 'indexeddb' },
  wasm: { name: 'WebAssembly', assetId: 'wasm' },
} as const;

export type DatabaseBrandId = keyof typeof databaseBrands;

export const databaseProductBrandIds = [
  'doris', 'starrocks', 'oceanbase', 'yugabytedb', 'h2', 'hsqldb', 'firebird', 'milvus', 'qdrant', 'iotdb', 'hbase', 'rocksdb', 'leveldb', 'surrealdb',
  'postgresql', 'mysql', 'mariadb', 'sqlite', 'sql-server', 'oracle',
  'duckdb', 'clickhouse', 'tidb', 'cockroachdb',
  'mongodb', 'couchdb', 'redis', 'valkey', 'cassandra',
  'scylladb', 'elasticsearch', 'opensearch', 'neo4j', 'influxdb', 'timescaledb',
  'indexeddb',
] as const satisfies readonly DatabaseBrandId[];

export function databaseLogoPath(id: DatabaseBrandId) {
  return `/logos/databases/${databaseBrands[id].assetId}.svg`;
}

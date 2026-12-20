import { recordedDatabases } from './databaseNavigation'
type RecordedProductId = typeof recordedDatabases[number]['id']

export type DockerEvidenceStatus = 'verified' | 'partial' | 'documented' | 'unsupported'
export type DockerRunMode = 'container' | 'custom-image' | 'browser' | 'restricted-image'

export interface DockerImageRef {
  role: 'builder' | 'runtime' | 'server' | 'client'
  tag: string
  digest?: string
  digestKey?: string
  source: 'official' | 'vendor' | 'custom-official-base' | 'community' | 'native'
}

export interface DockerCatalogEntry {
  id: RecordedProductId
  name: string
  mode: DockerRunMode
  status: DockerEvidenceStatus
  images: DockerImageRef[]
  toolRoots: string[]
  keyTools: string[]
  connectCommand: string
  queryCommand: string
  note?: string
}

type DockerProductSpec = Omit<DockerCatalogEntry, 'id' | 'name'>

const server = (digestKey: string, source: DockerImageRef['source'] = 'vendor'): DockerImageRef => ({
  role: 'server', tag: digestKey, digestKey, source,
})

const local = (
  digestKey: string,
  keyTools: string[],
  connectCommand: string,
  queryCommand: string,
  toolRoots = ['/usr/local/bin', '/usr/bin'],
): DockerProductSpec => ({
  mode: 'container', status: 'documented', images: [server(digestKey)], toolRoots, keyTools, connectCommand, queryCommand,
})

const specs = {
  postgresql: local('POSTGRESQL_IMAGE', ['postgres', 'psql', 'pg_dump', 'pg_restore', 'pg_isready'], 'psql postgresql://postgres@postgres:5432/postgres', 'CREATE TABLE → INSERT 3 rows → SELECT → \\dt → EXPLAIN'),
  mysql: local('MYSQL_IMAGE', ['mysqld', 'mysql', 'mysqladmin', 'mysqldump'], 'mysql -h mysql -u root -p', 'CREATE TABLE → INSERT → SELECT → SHOW TABLES → EXPLAIN'),
  mariadb: local('MARIADB_IMAGE', ['mariadbd', 'mariadb', 'mariadb-admin', 'mariadb-dump'], 'mariadb -h mariadb -u root -p', 'CREATE TABLE → INSERT → SELECT → SHOW TABLES → EXPLAIN'),
  sqlite: { ...local('SQLITE_IMAGE', ['sqlite3'], 'sqlite3 :memory:', '建表 → 写入 → 聚合 → sqlite_schema → EXPLAIN QUERY PLAN'),
    images: [{ role: 'client', tag: 'alpine/sqlite:3.53.4', digestKey: 'SQLITE_IMAGE', source: 'community' }],
    note: '使用 Alpine 打包的 SQLite CLI。执行 sqlite_source_id() 校验构建标识，再核对金额、表名与主键查询计划。' },
  'sql-server': local('SQLSERVER_IMAGE', ['sqlservr', 'sqlcmd'], 'sqlcmd -S sqlserver -U sa -P "$MSSQL_SA_PASSWORD"', 'CREATE TABLE → INSERT → SELECT → sys.tables → SHOWPLAN'),
  oracle: { ...local('ORACLE_IMAGE', ['sqlplus', 'lsnrctl'], 'sqlplus system@//oracle:1521/FREEPDB1', 'CREATE TABLE → INSERT → SELECT → USER_TABLES → EXPLAIN PLAN', ['/opt/oracle/product/26ai/dbhomeFree/bin', '/usr/bin']), note: '官方 Oracle AI Database Free Lite（container-registry.oracle.com/database/free）支持免登录拉取并内置 FREEPDB1 与 sqlplus；Enterprise/Standard 镜像仍需登录接受许可。' },
  duckdb: { ...local('DUCKDB_IMAGE', ['duckdb'], 'duckdb :memory:', '建表 → 写入 → 聚合 → SHOW TABLES → EXPLAIN', ['duckdb_functions()']),
    images: [{ role: 'client', tag: 'duckdb/duckdb:1.5.6', digestKey: 'DUCKDB_IMAGE', source: 'vendor' }],
    note: 'CLI 镜像不含 shell。使用 PRAGMA version 校验构建标识，从函数目录核对聚合、CSV 和 Parquet 读取能力。' },
  clickhouse: local('CLICKHOUSE_IMAGE', ['clickhouse', 'clickhouse-client', 'clickhouse-server'], 'clickhouse-client --host clickhouse', 'CREATE TABLE → INSERT → SELECT → SHOW TABLES → EXPLAIN'),
  tidb: local('TIDB_IMAGE', ['tidb-server', 'mysql'], 'mysql -h tidb -P 4000 -u root', 'MySQL 协议：CREATE TABLE → INSERT → SELECT → SHOW TABLES → EXPLAIN'),
  cockroachdb: local('COCKROACHDB_IMAGE', ['cockroach'], 'cockroach sql --insecure --host cockroach', 'CREATE TABLE → INSERT → SELECT → SHOW TABLES → EXPLAIN'),
  mongodb: local('MONGODB_IMAGE', ['mongod', 'mongosh'], 'mongosh mongodb://mongodb:27017', 'insertMany → find().sort() → show collections → explain'),
  couchdb: local('COUCHDB_IMAGE', ['couchdb', 'curl'], 'curl http://couchdb:5984/', 'PUT database → bulk docs → _find → _all_docs → _explain'),
  redis: local('REDIS_IMAGE', ['redis-server', 'redis-cli', 'redis-check-aof', 'redis-check-rdb'], 'redis-cli -h redis', 'XGROUP CREATE → XADD → XREADGROUP → XLEN/XPENDING'),
  valkey: local('VALKEY_IMAGE', ['valkey-server', 'valkey-cli', 'valkey-check-aof'], 'valkey-cli -h valkey', 'XGROUP CREATE → XADD → XREADGROUP → XLEN/XPENDING'),
  cassandra: local('CASSANDRA_IMAGE', ['cassandra', 'cqlsh', 'nodetool'], 'cqlsh cassandra 9042', 'CREATE KEYSPACE/TABLE → INSERT → SELECT → DESCRIBE TABLES → tracing'),
  scylladb: local('SCYLLADB_IMAGE', ['scylla', 'cqlsh', 'nodetool'], 'cqlsh scylladb 9042', 'CREATE KEYSPACE/TABLE → INSERT → SELECT → DESCRIBE TABLES → tracing'),
  elasticsearch: local('ELASTICSEARCH_IMAGE', ['elasticsearch', 'elasticsearch-cli', 'curl'], 'curl http://elasticsearch:9200', 'PUT index → bulk docs → _search → _cat/indices → _explain'),
  opensearch: local('OPENSEARCH_IMAGE', ['opensearch', 'opensearch-cli', 'curl'], 'curl http://opensearch:9200', 'PUT index → bulk docs → _search → _cat/indices → _explain'),
  neo4j: local('NEO4J_IMAGE', ['neo4j', 'neo4j-admin', 'cypher-shell'], 'cypher-shell -a neo4j://neo4j -u neo4j -p "$NEO4J_PASSWORD"', 'CREATE nodes → MATCH/ORDER BY → SHOW INDEXES → PROFILE'),
  influxdb: local('INFLUXDB_IMAGE', ['influxd', 'influx'], 'influx ping --host http://influxdb:8086', 'write fixed points → query → bucket list → query plan/status'),
  timescaledb: local('TIMESCALEDB_IMAGE', ['postgres', 'psql', 'timescaledb-tune'], 'psql postgresql://postgres@timescaledb:5432/postgres', 'CREATE EXTENSION/hypertable → INSERT → SELECT → \\dt → EXPLAIN'),
  indexeddb: { mode: 'browser', status: 'unsupported', images: [], toolRoots: [], keyTools: ['IndexedDB', 'Storage API'], connectCommand: 'indexedDB.open("library", 2)', queryCommand: '在 IndexedDB 工作台运行 JavaScript', note: 'IndexedDB 由浏览器提供，无独立的 Docker 服务或命令行客户端。' },
} satisfies Record<RecordedProductId, DockerProductSpec>

export const dockerCatalog: DockerCatalogEntry[] = recordedDatabases.map((product) => ({
  id: product.id,
  name: product.name,
  ...specs[product.id],
}))

export const dockerCatalogById: Record<string, DockerCatalogEntry | undefined> = Object.fromEntries(dockerCatalog.map((entry) => [entry.id, entry]))

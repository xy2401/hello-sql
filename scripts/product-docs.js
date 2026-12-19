import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
// WASM is a collection of engine guides, not a single installable server.
export const engineGuides = ['wasm']
export const products = fs.readdirSync(path.join(root, 'docs/products'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && !engineGuides.includes(entry.name)).map(entry => entry.name).sort()

// Additional manuals have official references and worked examples. Keep
// these separate from the products with imported result snapshots.
export const manuals = {
  doris: { host: 'doris.apache.org', commands: ['mysql'] },
  starrocks: { host: 'docs.starrocks.io', commands: ['mysql'] },
  oceanbase: { host: 'docs.oceanbase.com', commands: ['obclient'] },
  yugabytedb: { host: 'docs.yugabyte.com', commands: ['ysqlsh'] },
  h2: { host: 'www.h2database.com', commands: ['org.h2.tools.Shell', 'H2VERSION()'] },
  hsqldb: { host: 'hsqldb.org', commands: ['sqltool.jar', 'DATABASE_VERSION()'] },
  firebird: { host: 'firebirdsql.org', commands: ['isql', 'SHOW VERSION'] },
  milvus: { host: 'milvus.io', commands: ['MilvusClient', '19530'] },
  qdrant: { host: 'qdrant.tech', commands: ['curl', '6333'] },
  iotdb: { host: 'iotdb.apache.org', commands: ['start-cli.sh', '6667'] },
  hbase: { host: 'hbase.apache.org', commands: ['hbase shell', 'scan'] },
  rocksdb: { host: 'github.com/meta/rocksdb', commands: ['ldb', '--db='] },
  leveldb: { host: 'github.com/google/leveldb', commands: ['leveldbutil', 'DB::Open'] },
  surrealdb: { host: 'surrealdb.com', commands: ['surreal sql', 'SELECT'] },
}

export function reviewDate(text, product, original) {
  if (!Object.hasOwn(manuals, product)) return text.includes('资料核对日期：' + original)
  const date = text.match(/资料核对日期：([0-9]{4}-[0-9]{2}-[0-9]{2})。/)?.[1]
  return !!date && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
}

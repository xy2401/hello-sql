import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const tools = process.env.HELLO_DOCKER_HOME || path.join(root, '../hello-docker')
const { collectTools } = await import(pathToFileURL(path.resolve(tools, 'scripts/examples/tools.mjs')))

const orders = [
  'CREATE TABLE orders (id INTEGER PRIMARY KEY, amount INTEGER);',
  'INSERT INTO orders VALUES (1, 1200), (2, 2600), (3, 800);',
  'SELECT count(*) AS paid, sum(amount) AS total FROM orders WHERE amount >= 1000;',
].join(' ')
const duck = ['duckdb', ':memory:', '-csv', '-noheader', '-c']
const lookup = 'SELECT amount FROM orders WHERE id = 2;'

function embedded(id, required, command, expected, inventoryCommand) {
  return {
    id, repository: 'hello-sql', keys: [id.toUpperCase() + '_IMAGE'], examples: [],
    required, inventoryCommand,
    async checkSession(session, [ref]) {
      const result = await session.run(ref, command)
      assert.equal(result.stderr.trim(), '', id + ': unexpected error output')
      assert.match(result.stdout, expected, id + ': engine identity, aggregate, table or query plan mismatch')
      return 'argv ' + JSON.stringify(command) + '\n' + result.stdout
    },
  }
}

await collectTools(root, [
  embedded('sqlite', ['sqlite3'],
    ['sqlite3', '-batch', '-noheader', ':memory:', 'SELECT sqlite_version(), sqlite_source_id(); ' + orders +
      " SELECT name FROM sqlite_schema WHERE type = 'table'; EXPLAIN QUERY PLAN " + lookup],
    /^3\.53\.4\|2026-07-24 19:02:57 bf7c7f30031888f4e796e429ab3978879485813aaca6f641c7b33e4e09459bcc\n2\|3800\norders\nQUERY PLAN\n.*SEARCH orders USING INTEGER PRIMARY KEY/),
  // This image ships the CLI without a shell. Inspect the engine's function catalog directly.
  embedded('duckdb', ['count', 'sum', 'duckdb_tables', 'read_csv', 'read_parquet'],
    [...duck, 'PRAGMA version; ' + orders + ' SHOW TABLES; EXPLAIN ' + lookup],
    /^v1\.5\.6,069cc9f9b5,Variegata\n2,3800\norders\n[\s\S]*SEQ_SCAN[\s\S]*memory\.main\.orders/,
    [...duck, 'PRAGMA version; SELECT DISTINCT function_name FROM duckdb_functions() ' +
      "WHERE function_name IN ('count', 'sum', 'duckdb_tables', 'read_csv', 'read_parquet') ORDER BY 1;"]),
], process.argv.slice(2))

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { readExample } from './shared-capture/examples/record.mjs'
import { checkMeasurements, checkTop, datasetFile, datasetMount } from './shared-capture/vectors/validation.mjs'
import { manuals } from './manual-evidence.mjs'

// Exactness is specified here, not inferred from a high measured recall.
export const engines = {
  qdrant: { modes: { exact: true, hnsw: false } },
  milvus: { modes: { flat: true } },
  mongodb: { modes: { exact: true, ann: false }, file: 'search.js', runtime: ['8.0.40', /^MongoDB 8\.0\.40\b/m] },
  surrealdb: { modes: { cosine: true } },
  postgresql: { runtime: ['14.19 / pgvector 0.8.1', /PostgreSQL 14\.19\b[^\n]*\|0\.8\.1\b/] },
  yugabytedb: { runtime: ['2025.1 / pgvector 0.8.0-yb-1.0', /YB-2025\.1\.[^\n]*\|0\.8\.0-yb-1\.0\b/] },
  duckdb: { runtime: ['1.5.6', /^v1\.5\.6\b/] },
  sqlite: { runtime: ['3.53.4', /^3\.53\.4\b/] },
  doris: {},
  starrocks: {},
  oceanbase: {},
  redis: { modes: { flat: true, hnsw: false }, runtime: ['8.2.9', /Redis server v=8\.2\.9\b[\s\S]*\bsearch\b/i] },
  valkey: { modes: { flat: true, hnsw: false }, runtime: ['9.0.5 Bundle', /Valkey server v=9\.0\.5\b[\s\S]*\bsearch\b/i] },
  mysql: { runtime: ['8.4.11 Community', /^8\.4\.11$/] },
  mssqlserver: { directory: 'sql-server', runtime: ['2022 CU14 (16.0.4135.4)', /^16\.0\.4135\.4$/] },
  mariadb: { runtime: ['11.8.8', /^11\.8\.8-MariaDB\b/] },
  cassandra: { modes: { cosine: true, sai: false }, runtime: ['5.0.9', /\b5\.0\.9\b/] },
  cockroachdb: { runtime: ['25.2.0', /CockroachDB CCL v25\.2\.0\b/] },
  tidb: { runtime: ['8.5.0', /Release Version: v8\.5\.0\b/] },
  clickhouse: { runtime: ['25.8.32.4', /^25\.8\.32\.4$/] },
  neo4j: { modes: { cosine: true, hnsw: false }, runtime: ['2025.08.0 Community', /^2025\.08\.0$/] },
  elasticsearch: { modes: { exact: true, hnsw: false }, runtime: ['9.1.3', /"number"\s*:\s*"9\.1\.3"/] },
  opensearch: { modes: { exact: true, hnsw: false }, runtime: ['3.2.0 / k-NN', /"number"\s*:\s*"3\.2\.0"[\s\S]*\bopensearch-knn\b/] },
  oracle: { runtime: ['26ai Free 23.26.4.0.0', /^23\.26\.4\.0\.0$/] },
  timescaledb: { runtime: ['2.21.0 / pgvector 0.7.2', /^timescaledb\|2\.21\.0\nvector\|0\.7\.2$/] },
}

// CLI results contain the actual database row counts and ordered scores. Run
// time for a whole import process is not a per-query latency measurement.
function checkSql(stdout, ref) {
  const lines = stdout.trim().split(/\r?\n/).map(line => line.trim().split(/[,\s|]+/).map(Number))
  assert.deepEqual(lines.shift(), [ref.documents, ref.films], 'Unexpected table size')
  const queries = []
  for (const query of ref.queries) {
    for (const minYear of [0, 2000]) {
      const top = lines.splice(0, 5).map(values => {
        assert.equal(values.length, 4)
        assert.deepEqual(values.slice(0, 2), [query.row, minYear])
        return values.slice(2)
      })
      checkTop(top, minYear ? query.recent : query.top)
      queries.push({ row: query.row, minYear, top })
    }
  }
  assert.equal(lines.length, 0)
  return queries
}

export function vectorTask(root, id) {
  assert(Object.hasOwn(engines, id), 'Unknown vector example ' + id)
  const { modes, file = modes ? 'search.py' : 'search.sql', runtime = manuals[id] } = engines[id]
  const [version, pattern] = runtime
  const dir = 'demos/' + (engines[id].directory ?? id) + '/vectors/'
  const read = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'))
  const spec = read(dir + 'instance.json')
  const ordinary = spec.method === 'ordinary-sql'
  if (spec.method !== undefined) assert(ordinary && !modes, 'Invalid movie ranking method')
  const ref = read(datasetFile)
  const extraFiles = [
    { file: dir + 'instance.json', mount: 'src/instance.json' },
    { file: datasetFile, mount: datasetMount },
  ]
  if (file === 'search.py') extraFiles.push({ file: 'scripts/shared-capture/vectors/movie_probe.py', mount: 'src/movie_probe.py' })
  if (['redis', 'valkey'].includes(id)) extraFiles.push({ file: 'demos/vectors/resp_search.py', mount: 'src/resp_search.py' })
  if (['elasticsearch', 'opensearch'].includes(id)) extraFiles.push({ file: 'demos/vectors/search_http.py', mount: 'src/search_http.py' })
  if (id === 'milvus') extraFiles.push({ file: 'demos/milvus/manual/embedEtcd.yaml', mount: 'src/embedEtcd.yaml' })
  if (['doris', 'starrocks'].includes(id)) extraFiles.push({ file: 'demos/vectors/import_olap.py', mount: 'src/load.py' })
  const imageRef = spec.services ? spec.refs[spec.services[spec.runtime].image] : spec.image
  function parse(stdout) {
    if (!modes) return { ranking: checkSql(stdout, ref), ...(ordinary ? { method: spec.method } : {}) }
    const result = JSON.parse(stdout)
    if (id === 'qdrant') assert(result.details.indexed > 0, 'No indexed vectors')
    return { reports: checkMeasurements(result, ref, modes), details: result.details }
  }
  return {
    repository: 'hello-sql', language: id, sourceFile: dir + file, version, imageRef,
    versionArgv: spec.versionArgv, argv: spec.argv, service: Boolean(spec.services),
    dataset: { name: ref.dataset.name, mount: datasetMount }, extraFiles, parse,
    assertion: ordinary ? 'ordinary-sql-movie-ranking-with-year-filter' : 'movie-ranking-with-year-filter',
    assertVersion(value) { assert.match(value, pattern, id + ': unexpected engine version') },
    assertOutput(stdout, stderr) {
      assert.doesNotMatch(stderr, /^(?:ERROR[: ]|Error:|Traceback \(|Parser Error:|Runtime error)/mi)
      parse(stdout)
    },
  }
}

export function vectorResult(root, id) {
  const task = vectorTask(root, id)
  const result = readExample(root, task)
  if (!result) return null
  assert.equal(result.imageRef, task.imageRef)
  assert(!result.sourceDirty && !result.toolDirty, id + ': uncommitted source or collector')
  const { runtime, execution, engine, sourceSha, toolSha, imageRef, capturedAt, imageId } = result
  return { id, version: task.version, sourceFile: task.sourceFile, runtime, execution,
    engine, sourceSha, toolSha, imageRef, capturedAt, imageId, ...task.parse(result.output) }
}

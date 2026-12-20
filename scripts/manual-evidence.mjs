import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { readExample, sources } from './shared-capture/examples/record.mjs'

const vectors = [
  "all [(1, 1.0, 'book'), (2, 0.8, 'video')]",
  "books [(1, 1.0, 'book'), (3, 0.0, 'book')]",
]
function rows(...expected) {
  return stdout => {
    const actual = stdout.trim().split(/\r?\n/).map(line => line.trim().replace(/\s+/g, ' '))
    assert.deepEqual(actual, expected)
  }
}
function contains(...patterns) {
  return stdout => {
    for (const pattern of patterns) assert.match(stdout, pattern)
  }
}

// Versions, demonstrated result fields and execution scope are product decisions.
export const manuals = {
  rocksdb: ['10.10.1', /^RocksDB 10\.10\.1$/m, rows('snapshot evt:07:002', 'current evt:07:003 delivered',
    'evt:07:001 paid', 'evt:07:002 shipped', 'evt:07:003 delivered', 'events 3 keys 4'), 'manual.cc'],
  hsqldb: ['2.7.0', /^2\.7\.0$/m, contains(/^E\s+2\s+P11,P13\s*$/m, /^W\s+1\s+P14\s*$/m,
    /^P11\s+1\s*$/m, /PARCEL_DISPATCH/i)],
  hbase: ['2.6.5', /HBase 2\.6\.5\b/, stdout => {
    const cells = [...stdout.matchAll(/^ *(s\d+#\d+) column=m:temp, timestamp=[^,\n]+, value=(\d+)$/gm)]
    assert.deepEqual(cells.map(match => [match[1], Number(match[2])]), [
      ['s01#202603010800', 20], ['s01#202603010830', 24],
      ['s01#202603010800', 20], ['s01#202603010830', 22],
    ])
    const versions = [...stdout.matchAll(/^ *m:temp timestamp=([^,\n]+), value=(\d+)$/gm)]
    assert.deepEqual(versions.map(match => Number(match[2])), [22, 24])
    assert(versions[0][1] > versions[1][1], 'Cell versions must be newest first')
  }, 'manual.rb'],
  leveldb: ['JNI 1.8', /^LevelDB JNI 1\.8$/m, rows('provider org.fusesource.leveldbjni.internal.JniDB',
    'user:01:002 JOIN', 'user:01:010 CTE', 'count 2', 'reopened JOIN', 'removed true', 'other JSON'), 'Reading.java'],
  h2: ['2.3.232', /2\.3\.232\b/, contains(/--> 102 2600\s+--> 101 1200/, /--> 1 2 3800\s+--> 2 1 800/, /scanCount/i)],
  doris: ['3.0.8', /(?:doris|version)[^\n]*3\.0\.8/i, rows('2026-03-01 3 3500', '2026-03-02 1 2400')],
  starrocks: ['3.5.21', /\b3\.5\.21\b/, rows('1 101 5', '2 101 8', '1 2 11', '2 1 8')],
  oceanbase: ['4.3.5', /OceanBase[^\n]*4\.3\.5/i, rows('1 101 2', '101 20', '102 2')],
  yugabytedb: ['2025.1', /YB-2025\.1\./i,
    contains(/^102\|1500\n103\|2000\n7\|4500\n8\|600$/m, /Index (?:Only )?Scan|Seq Scan/, /Storage Read Requests/)],
  firebird: ['5.0', /[Ff]irebird.*5\.0|LI-V5\.0/, contains(/^\s*1\s+1\s+3\s*\n\s*2\s+1\s+4\s*$/m, /PLAN .*DISPATCH_TICKET/, /^\s*101\s+3\s*$/m)],
  iotdb: ['2.0.11', /2\.0\.11/, contains(/\|\s*s1\s*\|\s*2\s*\|\s*2\s*\|\s*22\.0\s*\|/,
    /\|\s*s2\s*\|\s*1\s*\|\s*1\s*\|\s*26\.0\s*\|/, /\|\s*22\.0\s*\|\s*58\.0\s*\|/)],
  surrealdb: ['3.0.0', /\b3\.0\.0\b/, contains(/learner: '小陈'/, /learner: 'Grace'/,
    /current_title: '基础入门'/, /original_title: '入门'/)],
  qdrant: ['1.15.0', /qdrant 1\.15\.0/i, rows(...vectors, 'books after update 3'), 'manual.py'],
  milvus: ['3.0.7', /3\.0\.7/, rows(...vectors, 'updated 2 book'), 'manual.py', ['embedEtcd.yaml']],
}

export function manualTask(root, id) {
  assert(Object.hasOwn(manuals, id), 'Unknown manual: ' + id)
  const [version, pattern, check, input = 'manual.sql', extra = []] = manuals[id]
  const dir = 'demos/' + id + '/manual/'
  const spec = JSON.parse(fs.readFileSync(path.join(root, dir, 'instance.json'), 'utf8'))
  return {
    repository: 'hello-sql', language: id, sourceFile: dir + input, version,
    versionArgv: spec.versionArgv, argv: spec.argv, imageRef: spec.refs[spec.services[spec.runtime].image],
    extraFiles: ['instance.json', ...extra].map(file => ({ file: dir + file, mount: 'src/' + file })),
    assertion: 'expected-' + id + '-result',
    assertVersion(value) { assert.match(value, pattern, id + ': unexpected engine version') },
    assertOutput(stdout, stderr) {
      assert.doesNotMatch(stdout + '\n' + stderr, /^(?:ERROR[: ]|Error:|Traceback \(|Statement failed|[^\n]*Exception:|Msg: .*error)|Parse error:/mi)
      check(stdout)
    },
  }
}

export function manualResult(root, id) {
  const task = manualTask(root, id)
  const result = readExample(root, task)
  if (!result) return null
  assert.equal(result.imageRef, task.imageRef)
  assert(!result.sourceDirty && !result.toolDirty, id + ': uncommitted source or collector')
  const inputs = sources(root, task)
  const spec = JSON.parse(inputs.find(file => file.mount === 'src/instance.json').text)
  return {
    ...result, version: task.version, sourceFile: task.sourceFile,
    input: inputs[0].text, inputSha256: inputs[0].sha256, images: spec.refs,
  }
}

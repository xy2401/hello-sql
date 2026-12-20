import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { officialEvidence } from '../../hello-docker/compose/mongo-samples/search/official/evidence.mjs'

// A manual, read-only import from the companion repository. VitePress only reads the exported JSON.
const root = fileURLToPath(new URL('../', import.meta.url))
const sample = JSON.parse(fs.readFileSync(path.join(root, 'docs/public/sample-data/mongodb.json'), 'utf8'))
const evidence = officialEvidence()
assert(evidence, 'Run the official MFlix search example in hello-docker first')
assert.equal(evidence.scope, 'official-mflix')
assert.equal(sample.source.runId, evidence.sourceRunId)
for (const { id, inputSha256 } of evidence.cases) {
  const operation = sample.examples.find(item => item.id === id)
  assert.equal(operation.status, 'skipped')
  assert.equal(operation.inputSha256, inputSha256)
  assert.equal(createHash('sha256').update(operation.query).digest('hex'), inputSha256)
}
const file = path.join(root, 'demos/mongodb/official-search.json')
const exported = JSON.stringify(evidence, null, 2) + '\n'
if (process.argv.includes('--check')) {
  assert.equal(fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n'), exported, 'Search supplement out of sync')
} else {
  fs.writeFileSync(file, exported)
}
console.log('Verified MongoDB search supplement:', evidence.sourceRunId, evidence.result.counts.vectors, 'stored vectors')

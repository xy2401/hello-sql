import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { searchEvidence } from '../../hello-docker/compose/mongo-samples/search/evidence.mjs'

// A manual, read-only import from the companion repository. VitePress only reads the exported JSON.
const root = fileURLToPath(new URL('../', import.meta.url))
const sample = JSON.parse(fs.readFileSync(path.join(root, 'docs/public/sample-data/mongodb.json'), 'utf8'))
const evidence = searchEvidence()
assert(evidence, 'Run the archived search example in hello-docker first')
const operation = sample.examples.find(item => item.id === evidence.caseId)
assert.equal(operation.status, 'skipped')
assert.equal(sample.source.runId, evidence.sourceRunId)
assert.equal(operation.inputSha256, evidence.inputSha256)
assert.equal(sample.examples.find(item => item.id === evidence.result.sample)?.outputSha256, evidence.sampleSha256)
const file = path.join(root, 'demos/mongodb/search.json')
const exported = JSON.stringify(evidence, null, 2) + '\n'
if (process.argv.includes('--check')) {
  assert.equal(fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n'), exported, 'Search supplement out of sync')
} else {
  fs.writeFileSync(file, exported)
}
console.log('Verified MongoDB search supplement:', evidence.sourceRunId, evidence.result.indexed, 'movies')

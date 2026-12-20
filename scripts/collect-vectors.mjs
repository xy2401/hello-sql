import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { vectorTask, vectorResult } from './vector-evidence.mjs'
import { evidencePath, verifyRecord } from './shared-capture/examples/record.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const tools = process.env.HELLO_DOCKER_HOME || path.join(root, '../hello-docker')
const load = name => import(pathToFileURL(path.resolve(tools, 'scripts/examples', name + '.mjs')))
const { createSession, buildBatch, publish } = await load('collect')
const { captureServiceExample } = await load('service-example')
const ids = process.argv.slice(2)
assert(ids.length && ids.length === new Set(ids).size, 'Select distinct database ids')
const tasks = ids.map(id => vectorTask(root, id))
const session = await createSession(root, 'podman')
console.log(JSON.stringify(session.origin))
assert(!session.origin.sourceDirty && !session.origin.toolDirty)
for (const task of tasks) {
  const id = task.language
  const destination = evidencePath(root, task)
  console.log('Starting', id)
  try {
    const record = task.service
      ? await captureServiceExample(root, session, task)
      : (await buildBatch(root, [{ task, ref: task.imageRef }], session)).get(destination).record
    assert.equal(record.imageRef, task.imageRef)
    verifyRecord(root, task, record)
    publish(new Map([[destination, JSON.stringify(record, null, 2) + '\n']]))
    const result = vectorResult(root, id)
    console.log('PASS', id, result.version, result.reports?.map(r => [r.mode, r.minYear, r.recall, r.p50, r.p95])
      ?? result.ranking.length + ' exact rankings')
  } catch (error) {
    console.error('FAILED', id, error.message.slice(-1600), JSON.stringify(error.actual)?.slice(0, 350))
    process.exitCode = 1
  }
}

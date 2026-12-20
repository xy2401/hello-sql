import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { manualTask, manualResult } from './manual-evidence.mjs'
import { evidencePath } from './shared-capture/examples/record.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const tools = process.env.HELLO_DOCKER_HOME || path.join(root, '../hello-docker')
const load = name => import(pathToFileURL(path.resolve(tools, 'scripts/examples', name + '.mjs')))
const { createSession, publish } = await load('collect')
const { captureServiceExample } = await load('service-example')
const ids = process.argv.slice(2)
assert(ids.length && ids.length === new Set(ids).size, 'Select manual ids')
const tasks = ids.map(id => manualTask(root, id))
const session = await createSession(root, 'podman')
console.log(JSON.stringify(session.origin))
assert(!session.origin.sourceDirty && !session.origin.toolDirty)
for (const task of tasks) {
  const id = task.language
  console.log('Starting', id)
  try {
    const record = await captureServiceExample(root, session, task)
    assert.equal(record.imageRef, task.imageRef)
    publish(new Map([[evidencePath(root, task), JSON.stringify(record, null, 2) + '\n']]))
    const verified = manualResult(root, id)
    console.log('PASS', id, verified.runtime.slice(0, 95), verified.output.slice(-165))
  } catch (error) {
    console.error('FAILED', id, error.message, JSON.stringify(error.actual)?.slice(0, 950))
    process.exitCode = 1
  }
}

// mongosh on a new Atlas Local instance. Use the same unmodified float32
// coordinates as the SQL and language programs, without a model or API key.
(async () => {
  const fs = require('node:fs')
  const { performance } = require('node:perf_hooks')
  const assert = require('node:assert/strict')
  const { queryRows } = JSON.parse(fs.readFileSync('/src/instance.json'))
  const bytes = fs.readFileSync('/dataset/movies.f32')
  const stride = 8 + 2048 * 4
  const rows = []
  for (let offset = 0; offset < bytes.length; offset += stride) {
    const embedding = Array.from({ length: 2048 }, (_, i) => bytes.readFloatLE(offset + 8 + 4 * i))
    rows.push({ _id: rows.length, film: bytes.readUInt32LE(offset),
      year: bytes.readUInt32LE(offset + 4), embedding })
  }
  const collection = db.vector_movies
  for (let i = 0; i < rows.length; i += 64) {
    await collection.insertMany(rows.slice(i, i + 64))
  }

  const fields = [
    { type: 'vector', path: 'embedding', numDimensions: 2048, similarity: 'cosine' },
    { type: 'filter', path: 'film' }, { type: 'filter', path: 'year' },
  ]
  const built = await db.runCommand({
    createSearchIndexes: 'vector_movies',
    indexes: [{ type: 'vectorSearch', name: 'plots', definition: { fields } }],
  })
  assert.equal(built.ok, 1)
  const deadline = Date.now() + 90_000
  for (;;) {
    const [state] = await collection.getSearchIndexes('plots')
    if (state?.queryable && state.status === 'READY') break
    if (state?.status === 'FAILED' || Date.now() > deadline) throw Error('Index unavailable')
    await sleep(1000)
  }

  async function search({ row, minYear }, exact) {
    const { embedding, film } = rows[row]
    const filter = { film: { $ne: film } }
    if (minYear) filter.year = { $gte: minYear }
    const options = exact ? { exact: true } : { numCandidates: 120 }
    const start = performance.now()
    const hits = await collection.aggregate([
      { $vectorSearch: { index: 'plots', path: 'embedding', queryVector: embedding,
        limit: 24, filter, ...options } },
      { $project: { _id: 0, film: 1, year: 1, score: { $meta: 'vectorSearchScore' } } },
    ]).toArray()
    const ms = performance.now() - start
    const best = new Map()
    for (const hit of hits) {
      assert(hit.year >= minYear && hit.film !== film)
      best.set(hit.film, Math.max(hit.score, best.get(hit.film) ?? -1))
    }
    const top = [...best].sort(([a, x], [b, y]) => y - x || a - b).slice(0, 5)
    return { top, ms: Number(ms.toFixed(4)) }
  }

  const modes = {}
  for (const mode of ['exact', 'ann']) {
    const samples = queryRows.flatMap(row => [0, 2000].map(minYear => ({ row, minYear, ms: [] })))
    for (const sample of samples) sample.top = (await search(sample, mode === 'exact')).top
    for (let run = 0; run < 5; run++) {
      for (const sample of samples) {
        const { top, ms } = await search(sample, mode === 'exact')
        assert.deepEqual(top.map(([id]) => id), sample.top.map(([id]) => id))
        sample.ms.push(ms)
      }
    }
    modes[mode] = samples
  }
  print(JSON.stringify({ documents: await collection.countDocuments({}),
    films: (await collection.distinct('film')).length, modes }))
})()

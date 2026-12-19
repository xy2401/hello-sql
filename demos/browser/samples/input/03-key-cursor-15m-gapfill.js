// openKeyCursor 免反序列化仅扫复合索引键 [ts, status_code, client_id] 完成 15m 空桶补零与去重
async function query(db, { reqToPromise, continueCursor }) {
  const originMs = Date.parse('2026-10-01T00:00:00Z');
  const stepMs = 15 * 60 * 1000;
  const buckets = new Map();
  for (let i = 0; i < 6; i += 1) {
    const iso = new Date(originMs + i * stepMs).toISOString();
    buckets.set(iso, { bucket_utc: iso, total_requests: 0, error_5xx: 0, clients: new Set() });
  }

  const tx = db.transaction('api_events', 'readonly');
  const idx = tx.objectStore('api_events').index('by_ts_status_client');
  const range = IDBKeyRange.bound(
    ['2026-10-01T00:00:00Z', 0, ''],
    ['2026-10-01T01:30:00Z', 999, '\uffff'],
    false,
    true
  );

  let cursor = await reqToPromise(idx.openKeyCursor(range));
  while (cursor) {
    const [ts, statusCode, clientId] = cursor.key;
    const slotIso = new Date(Math.floor((Date.parse(ts) - originMs) / stepMs) * stepMs + originMs).toISOString();
    const bucket = buckets.get(slotIso);
    if (bucket) {
      bucket.total_requests += 1;
      if (statusCode >= 500) bucket.error_5xx += 1;
      bucket.clients.add(clientId);
    }
    cursor = await continueCursor(cursor);
  }

  return [...buckets.values()].map(b => ({
    bucket_utc: b.bucket_utc,
    total_requests: b.total_requests,
    error_5xx: b.error_5xx,
    unique_clients: b.clients.size,
  }));
}

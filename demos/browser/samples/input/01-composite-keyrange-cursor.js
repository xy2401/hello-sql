// 复合数组索引 ['status', 'created_at', 'order_id'] + upperOpen 倒序游标深分页
async function query(db, { reqToPromise, continueCursor }) {
  const tx = db.transaction('orders', 'readonly');
  const index = tx.objectStore('orders').index('by_status_created_id');
  const range = IDBKeyRange.bound(
    ['PAID', '2026-10-01T00:00:00Z', ''],
    ['PAID', '2026-10-01T00:50:00Z', 'ORD-0009'],
    false,
    true
  );

  const rows = [];
  let cursor = await reqToPromise(index.openCursor(range, 'prev'));
  while (cursor && rows.length < 4) {
    const { order_id, customer_id, category, amount, created_at } = cursor.value;
    rows.push({ order_id, customer_id, category, amount, created_at });
    cursor = await continueCursor(cursor);
  }
  return rows;
}

// multiEntry 标签数组索引定位候选集 + items.some() 单元素多条件匹配（排除 ORD-0004 跨元素误命中）
async function query(db, { reqToPromise, continueCursor }) {
  const tx = db.transaction('orders', 'readonly');
  const tagIdx = tx.objectStore('orders').index('by_tag');
  const rows = [];

  let cursor = await reqToPromise(tagIdx.openCursor(IDBKeyRange.only('vip')));
  while (cursor) {
    const doc = cursor.value;
    const hasHighValueDbItem = doc.status === 'PAID' && doc.items.some(
      item => item.category === 'database' && item.qty >= 2 && item.unit_price >= 200
    );
    if (hasHighValueDbItem) {
      rows.push({
        order_id: doc.order_id,
        customer_id: doc.customer_id,
        amount: doc.amount,
        tags: doc.tags,
        matched_items: doc.items,
      });
    }
    cursor = await continueCursor(cursor);
  }
  return rows;
}

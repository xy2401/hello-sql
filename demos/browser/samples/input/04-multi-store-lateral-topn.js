// 单一 readonly 事务跨 ['customers', 'orders'] 横向取每位 VIP 客户金额最高前 2 笔已付订单
async function query(db, { reqToPromise, continueCursor }) {
  const tx = db.transaction(['customers', 'orders'], 'readonly');
  const custIdx = tx.objectStore('customers').index('by_tier');
  const orderIdx = tx.objectStore('orders').index('by_customer_status_amount');

  const vips = await reqToPromise(custIdx.getAll(IDBKeyRange.only('vip')));
  vips.sort((a, b) => a.customer_id.localeCompare(b.customer_id));

  const rows = [];
  for (const cust of vips) {
    const range = IDBKeyRange.bound(
      [cust.customer_id, 'PAID', 0],
      [cust.customer_id, 'PAID', Number.MAX_SAFE_INTEGER]
    );
    let cursor = await reqToPromise(orderIdx.openCursor(range, 'prev'));
    let rank = 0;
    while (cursor && rank < 2) {
      rank += 1;
      rows.push({
        customer_id: cust.customer_id,
        customer_name: cust.name,
        rank,
        order_id: cursor.value.order_id,
        amount: cursor.value.amount,
        created_at: cursor.value.created_at,
      });
      cursor = await continueCursor(cursor);
    }
  }
  return rows;
}

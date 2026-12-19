// store.add() 幂等防重：在 onerror 中调用 event.preventDefault() 防止重复键回滚整个外层事务
async function query(db) {
  function tryAdd(store, record) {
    return new Promise((resolve, reject) => {
      const req = store.add(record);
      req.onsuccess = () => resolve({ idempotency_key: record.idempotency_key, applied: true, note: '新幂等键写入成功' });
      req.onerror = event => {
        if (req.error?.name === 'ConstraintError') {
          event.preventDefault();
          event.stopPropagation();
          resolve({ idempotency_key: record.idempotency_key, applied: false, note: 'ConstraintError 已拦截，外层事务继续存活' });
          return;
        }
        reject(req.error);
      };
    });
  }

  const tx = db.transaction('idempotency_keys', 'readwrite');
  const store = tx.objectStore('idempotency_keys');

  const r1 = await tryAdd(store, { idempotency_key: 'IDEM-EVT-9001', order_id: 'ORD-DUP', amount: 999 });
  const r2 = await tryAdd(store, { idempotency_key: 'IDEM-EVT-9002', order_id: 'ORD-NEW', amount: 420 });

  // 读取当前事务内可见快照后主动回滚演示写入，保持种子库零副作用
  const countInTx = await new Promise((res, rej) => {
    const c = store.count();
    c.onsuccess = () => res(c.result);
    c.onerror = () => rej(c.error);
  });
  tx.abort();

  return [
    { ...r1, visible_store_count_in_tx: countInTx },
    { ...r2, visible_store_count_in_tx: countInTx },
  ];
}

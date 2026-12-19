// 利用 '\uffff' 构造闭区间上限实现不区分大小写左前缀索引扫描（基于冗余小写列 title_lower）
async function query(db, { reqToPromise }) {
  const prefix = 'distributed ';
  const tx = db.transaction('products', 'readonly');
  const idx = tx.objectStore('products').index('by_title_lower');
  const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);

  const matched = await reqToPromise(idx.getAll(range));
  return matched
    .sort((a, b) => b.revenue - a.revenue)
    .map(({ sku, title, category, revenue }) => ({ sku, title, category, revenue }));
}

// W3C 合法键边界实测：null 与缺失字段不入二级索引，空串 "" 正常入索引，boolean 键抛 DataError
async function query(db, { reqToPromise }) {
  let booleanKeyError = null;
  try {
    IDBKeyRange.only(true);
  } catch (err) {
    booleanKeyError = `${err.name}: boolean is not a valid IndexedDB key`;
  }

  const tx = db.transaction('customers', 'readonly');
  const store = tx.objectStore('customers');
  const couponIdx = store.index('by_coupon');

  const allCustomers = await reqToPromise(store.getAll());
  const indexedCustomers = await reqToPromise(couponIdx.getAll());
  const indexedIds = new Set(indexedCustomers.map(c => c.customer_id));

  return allCustomers.map(c => ({
    customer_id: c.customer_id,
    name: c.name,
    coupon_value_type: c.coupon_code === undefined ? 'undefined (missing)' : (c.coupon_code === null ? 'null' : `string (${JSON.stringify(c.coupon_code)})`),
    present_in_secondary_index: indexedIds.has(c.customer_id),
    boolean_key_probe: booleanKeyError,
  }));
}

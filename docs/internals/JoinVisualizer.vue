<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const customers = [{ id: 1, name: '林晓' }, { id: 2, name: '周宁' }, { id: 3, name: '苏禾' }];
const orders = [{ id: 101, customer: 1 }, { id: 102, customer: 1 }, { id: 103, customer: 2 }, { id: 104, customer: 4 }];
const joins = ['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS'];
const kind = ref('LEFT');
const second = ref(true);
const selected = ref(0);
const sales = computed(() => orders.filter(order => second.value || order.id !== 102));
type Pair = { customer?: typeof customers[number]; order?: typeof orders[number] };
const pairs = computed(() => {
  const result: Pair[] = [];
  for (const customer of customers) {
    const matching = sales.value.filter(order => kind.value === 'CROSS' || order.customer === customer.id);
    for (const order of matching) result.push({ customer, order });
    if (!matching.length && ['LEFT', 'FULL'].includes(kind.value)) result.push({ customer });
  }
  if (['RIGHT', 'FULL'].includes(kind.value)) {
    for (const order of sales.value) {
      if (!customers.some(item => item.id === order.customer)) result.push({ order });
    }
  }
  return result;
});
watch([kind, second], () => { selected.value = 0; });
const current = computed(() => pairs.value[selected.value]);
</script>

<template>
  <div class="join-box">
    <div class="switches">
      <button v-for="key in joins" :key="key" :aria-pressed="kind === key" @click="kind = key">{{ key }}</button>
      <label><input type="checkbox" v-model="second"> 保留订单 102</label>
    </div>
    <pre><code>SELECT c.name, o.id
FROM customers c
{{ kind }} JOIN orders o{{ kind === 'CROSS' ? '' : ' ON c.id = o.customer_id' }}</code></pre>
    <div class="flow">
      <div>
        <strong>客户 c</strong>
        <div class="label">id · name</div>
        <div v-for="c in customers" :key="c.id" class="row" :class="{ hit: c.id === current?.customer?.id }">{{ c.id }}　{{ c.name }}</div>
      </div>
      <div>
        <strong>订单 o</strong>
        <div class="label">id · customer_id</div>
        <div v-for="o in sales" :key="o.id" class="row" :class="{ hit: o.id === current?.order?.id }">{{ o.id }}　{{ o.customer }}</div>
      </div>
      <div>
        <strong>结果 · {{ pairs.length }} 行</strong>
        <div class="label">name · id</div>
        <button v-for="(row, i) in pairs" :key="i" class="row" :aria-pressed="selected === i" @click="selected = i">
          {{ row.customer?.name ?? 'NULL' }}　{{ row.order?.id ?? 'NULL' }}
        </button>
      </div>
    </div>
    <div class="summary" aria-live="polite">
      第 {{ selected + 1 }} 行 ·
      <template v-if="kind === 'CROSS'">每一名客户都与每一张订单组合，共 3 × {{ sales.length }} 行。</template>
      <template v-else-if="!current?.customer">客户 {{ current?.order?.customer }} 不在清单中，左侧补 NULL。</template>
      <template v-else-if="!current?.order">{{ current.customer.name }} 没有订单，右侧补 NULL。</template>
      <template v-else>客户 {{ current.customer.id }} 与订单 {{ current.order.id }} 的 customer_id 相同。</template>
      <br>COUNT(*) = {{ pairs.length }}　COUNT(o.id) = {{ pairs.filter(pair => pair.order).length }}
    </div>
  </div>
</template>

<style scoped>
.join-box { padding: 16px; border: 1px solid var(--sql-line); border-radius: 12px; font-size: 14px; }
.switches, .flow { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
button, .row { padding: 4px 11px; border: 1px solid var(--sql-line); border-radius: 6px; }
.row { width: 100%; display: block; text-align: left; margin-bottom: 6px; font-variant-numeric: tabular-nums; }
button:hover { border-color: var(--vp-c-brand-1); }
button[aria-pressed=true] { color: white; background: var(--doc-action-bg); }
.hit { color: var(--vp-c-brand-1); border-color: currentColor; background: var(--vp-c-brand-soft); }
.flow { align-items: start; gap: 16px; }
.flow > div { flex: 1 1 130px; }
.label { font-size: 12px; color: var(--vp-c-text-2); }
pre { overflow-x: auto; padding: 12px; margin: 14px 0; background: var(--vp-c-bg-soft); }
pre code { background: none; padding: 0; }
.summary { margin-top: 10px; color: var(--vp-c-brand-1); }
</style>

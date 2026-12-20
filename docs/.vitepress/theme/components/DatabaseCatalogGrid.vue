<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import { data as manualEvidence } from '../data/manualEvidence.data';
import { databaseProfiles } from '../data/databaseProfiles';
import { productGroups } from '../data/databaseNavigation';
import { vectorProducts } from '../data/vectorProducts';
import { findManual } from '../data/additions';
import { connectionStringProfiles } from '../data/connectionStrings';
import DatabaseLogo from './DatabaseLogo.vue';

const query = ref('');
const group = ref('');
const mode = ref('');
function cardDetails(id: string, href: string) {
  if (id === 'wasm') return {
    family: 'WebAssembly 数据库引擎',
    positioning: '比较 SQLite、DuckDB、PGlite（PostgreSQL）和 SurrealDB 的浏览器版本，选择引擎运行示例。',
    keywords: ['OPFS', '持久化', '浏览器'],
    modes: ['browser'],
    links: [
      { text: '运行与存储对比', href: '/matrix/browser-wasm' },
      { text: '浏览器实验', href: '/playground/' },
    ],
  };

  const profile = databaseProfiles[id];
  const manual = findManual(id);
  const vector = vectorProducts.find(item => item.id === id);
  const connection = connectionStringProfiles.find(item => item.id === id);
  const modes = [manual ? 'manual' : 'snapshot'];
  const links = [
    { text: id === 'indexeddb' ? '调用与调试' : '连接', href: href + 'cli' },
    manual ? { text: '手册示例', href: href + 'syntax/#example' } : { text: '采集案例', href: href + 'sample-data-ops' },
  ];
  if (manualEvidence[id]) links.push({ text: '手册实测', href: href + '#capture' });
  if (vector) {
    modes.push('vector');
    links.push({ text: '向量检索', href: href + 'vectors' });
  }
  if (profile.liveEngine) {
    modes.push('browser');
    links.push({ text: '浏览器实验', href: '/playground/' + profile.liveEngine });
  }
  return {
    family: profile.family, positioning: profile.positioning, modes, links,
    keywords: [profile.query, ...profile.useCases, connection?.protocol, connection?.kind, ...(manual?.keywords ?? []),
      ...(vector ? ['向量检索', 'vector', vector.storage, vector.order, vector.requirement] : [])],
  };
}

const products = productGroups.flatMap(({ items, title }) => items.map(db => {
  const card = cardDetails(db.id, db.href);
  const tokens = [db.id, db.name, title, card.family, card.positioning, ...card.keywords, manualEvidence[db.id]?.version];
  return { ...db, title, ...card, search: tokens.join(' ').toLowerCase() };
}));
const visible = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/);
  return products.filter(item =>
    (!group.value || item.title === group.value) &&
    (!mode.value || item.modes.includes(mode.value)) &&
    terms.every(term => item.search.includes(term)));
});
function reset() { query.value = group.value = mode.value = ''; }

onMounted(() => {
  const params = new URLSearchParams(location.search);
  query.value = params.get('q') ?? '';
  const selected = params.get('group');
  group.value = productGroups.find(entry => entry.title === selected)?.title ?? '';
  const requested = params.get('mode') ?? '';
  if (['browser', 'manual', 'snapshot', 'vector'].includes(requested)) mode.value = requested;
  watch([query, group, mode], () => {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries({ q: query.value, group: group.value, mode: mode.value })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, '', url);
  });
});
</script>

<template>
  <div class="catalog">
    <div class="filters">
      <input v-model="query" type="search" placeholder="名称或关键词，如 Doris、JDBC、向量" aria-label="搜索数据库">
      <select v-model="group" aria-label="产品分类">
        <option value="">全部分类</option>
        <option v-for="entry in productGroups" :key="entry.title">{{ entry.title }}</option>
      </select>
      <select v-model="mode" aria-label="示例类型">
        <option value="">全部示例</option><option value="browser">浏览器实验</option>
        <option value="manual">手册示例</option><option value="snapshot">采集案例</option>
        <option value="vector">向量检索</option>
      </select>
      <button type="button" @click="reset">重置</button>
    </div>
    <div class="count" role="status">{{ visible.length }} / {{ products.length }} 个条目</div>
    <p v-if="!visible.length">没有匹配的产品。请减少关键词或重置筛选。</p>
    <div class="database-catalog-grid">
      <article v-for="item in visible" :key="item.id">
        <a class="summary" :href="withBase(item.href)">
          <DatabaseLogo :id="item.id" :size="40" />
          <div><strong>{{ item.name }}</strong><small>{{ item.family }}</small></div>
        </a>
        <p>{{ item.positioning }}</p>
        <div class="links">
          <a v-for="link in item.links" :key="link.href" :href="withBase(link.href)">{{ link.text }}</a>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.catalog { margin-top: 24px; }
.filters, .links, .summary { display: flex; gap: 12px; align-items: center; }
.filters, .links { flex-wrap: wrap; }
.filters { background: var(--sql-panel); border-radius: 12px; padding: 14px; }
input, button, select { padding: 7px 12px; min-width: 0; font-size: 14px; line-height: 24px; border: 1px solid var(--sql-line); border-radius: 7px; color: var(--vp-c-text-1); background: var(--vp-c-bg); }
input { flex: 3 1 270px; }
select { appearance: auto; flex: 1 1 140px; }
.count { margin: 15px 0 9px; color: var(--vp-c-text-2); font-size: 14px; }
.database-catalog-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(285px, 100%), 1fr)); gap: 14px; }
article { display: flex; flex-direction: column; min-width: 0; padding: 20px; border: 1px solid var(--sql-line); border-radius: 12px; }
article:hover, button:hover { border-color: var(--vp-c-brand-1); }
.summary { color: var(--vp-c-text-1); text-decoration: none; line-height: 1.5; }
.summary:hover { color: var(--vp-c-brand-1); }
small, p { color: var(--vp-c-text-2); }
small { display: block; font-size: 13px; }
p { font-size: 14px; line-height: 1.8; margin: 12px 0 16px; }
.links { margin-top: auto; font-size: 14px; }
</style>

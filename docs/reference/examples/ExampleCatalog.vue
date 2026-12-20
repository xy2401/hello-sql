<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import { data } from './catalog.data';
import { manualList } from '../../.vitepress/theme/data/additions';
import DatabaseLogo from '../../.vitepress/theme/components/DatabaseLogo.vue';
import { sampleStatusLabels } from '../../.vitepress/theme/data/sampleData';

const products = [...new Set(data.map(row => row.product))];
const categories = [...new Set(data.map(row => row.category))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
const languages = [...new Set(data.map(row => row.language))].sort();
const captured = data.filter(row => row.status === 'passed' || row.supplemented).length;
const supplemented = data.filter(row => row.supplemented).length;
const query = ref('');
const product = ref('');
const category = ref('');
const language = ref('');
const evidence = ref('');
const guides = computed(() => {
  if (product.value || category.value || language.value || evidence.value) return [];
  const words = query.value.toLowerCase().trim().split(/\s+/);
  return manualList.filter(({ profile, keywords }) => {
    const terms = [profile.id, profile.name, profile.family, profile.query, ...keywords].join(' ').toLowerCase();
    return words.every(word => terms.includes(word));
  });
});
const page = ref(1);
const pageSize = 15;
const matches = computed(() => {
  const words = query.value.toLowerCase().trim().replace(/top[- ]n/g, 'topn').split(/\s+/);
  return data.filter(item => {
    if (product.value && product.value !== item.product) return false;
    if (category.value && category.value !== item.category) return false;
    if (language.value && language.value !== item.language) return false;
    const status = item.supplemented ? 'passed' : item.status;
    if (evidence.value === 'plan' ? !item.hasPlan : evidence.value && evidence.value !== status) return false;
    const haystack = [item.title, item.category, item.product, item.language, item.keywords].join(' ').toLowerCase().replace(/top[- ]n/g, 'topn');
    return words.every(word => haystack.includes(word));
  });
});
const pages = computed(() => Math.max(1, Math.ceil(matches.value.length / pageSize)));
const visible = computed(() => matches.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const fields = { q: query, product, category, language, evidence };

function reset() {
  for (const field of Object.values(fields)) field.value = '';
}

onMounted(() => {
  const url = new URL(location.href);
  for (const [key, field] of Object.entries(fields)) field.value = url.searchParams.get(key) ?? '';
  if (!products.some(name => name === product.value)) product.value = '';
  const requested = Number(url.searchParams.get('page'));
  if (Number.isInteger(requested) && requested > 0) page.value = Math.min(requested, pages.value);
  watch(Object.values(fields), () => { page.value = 1; }, { flush: 'sync' });
  watch([...Object.values(fields), page], () => {
    const target = new URL(location.href);
    for (const [key, field] of Object.entries(fields)) {
      if (field.value) target.searchParams.set(key, field.value);
      else target.searchParams.delete(key);
    }
    if (page.value > 1) target.searchParams.set('page', String(page.value));
    else target.searchParams.delete('page');
    history.replaceState(history.state, '', target);
  });
});
</script>

<template>
  <div class="catalog">
    <div class="summary">历史记录 · {{ products.length }} 个产品 · {{ data.length }} 个案例 · {{ captured }} 个已采集（含 {{ supplemented }} 项补测） · {{ data.length - captured }} 个未采集</div>
    <div class="filters">
      <input v-model="query" type="search" placeholder="搜索标题或关键字，如 Top-N、JOIN" aria-label="搜索案例">
      <select v-model="product" aria-label="数据库产品">
        <option value="">全部采集产品</option><option v-for="item in products" :key="item">{{ item }}</option>
      </select>
      <select v-model="category" aria-label="案例主题">
        <option value="">全部主题</option><option v-for="item in categories" :key="item">{{ item }}</option>
      </select>
      <select v-model="language" aria-label="查询语言">
        <option value="">全部语言</option><option v-for="item in languages" :key="item" :value="item">{{ item.toUpperCase() }}</option>
      </select>
      <select v-model="evidence" aria-label="采集状态">
        <option value="">全部状态</option><option value="plan">有执行计划</option>
        <option v-for="(text, key) in sampleStatusLabels" :key="key" :value="key">{{ text }}</option>
      </select>
      <button @click="reset">清除筛选</button>
    </div>
    <details v-if="guides.length" :open="!!query.trim()" class="guides">
      <summary>另有 {{ guides.length }} 款产品的手册示例，不计入历史采集</summary>
      <a v-for="item in guides" :key="item.profile.id" :href="withBase('/products/' + item.profile.id + '/syntax/#example')">
        {{ item.profile.name }} · {{ item.keywords[0] }}
      </a>
    </details>
    <div class="bar">
      <span role="status">找到 {{ matches.length }} 个历史案例</span>
      <template v-if="pages > 1">
        <button :disabled="page <= 1" @click="page--">上一页</button>
        {{ page }} / {{ pages }}
        <button :disabled="page >= pages" @click="page++">下一页</button>
      </template>
    </div>
    <p v-if="!matches.length && !guides.length">没有符合条件的记录，请更换关键词或清除筛选。</p>
    <article v-for="item in visible" :key="item.href">
      <span><DatabaseLogo :id="item.brand" :size="26" />{{ item.product }}</span>
      <div>
        <a :href="withBase(item.href)">{{ item.title }}</a>
        <small>{{ item.category }} · {{ item.language.toUpperCase() }} · {{ item.supplemented ? '补测通过' : sampleStatusLabels[item.status] }}</small>
      </div>
      <a v-if="item.hasPlan" class="plan" :href="withBase(item.href + '&view=plan')">执行计划 ↗</a>
    </article>
  </div>
</template>

<style scoped>
.catalog { margin-top: 24px; }
.guides { margin: 15px 0; font-size: 14px; }
.guides summary { cursor: pointer; color: var(--vp-c-text-2); }
.guides a { display: inline-block; margin-right: 18px; }
.summary { color: var(--vp-c-brand-1); font-weight: 600; margin-bottom: 14px; }
.filters, .bar, article span { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; }
.filters { background: var(--vp-c-bg-soft); padding: 15px; border-radius: 12px; }
input, select, button { background: var(--vp-c-bg); border: 1px solid var(--vp-c-divider); border-radius: 7px; font-size: 14px; padding: 5px 10px; color: var(--vp-c-text-1); min-width: 0; }
input { flex: 2 1 260px; }
select { flex: 1 1 124px; max-width: 100%; appearance: auto; }
button:hover { border-color: var(--vp-c-brand-1); }
button:disabled { opacity: .5; cursor: default; }
.bar { margin: 18px 0 10px; font-size: 14px; }
.bar span { margin-right: auto; }
article { display: grid; grid-template-columns: 190px minmax(0, 1fr) 98px; align-items: center; border-top: 1px solid var(--vp-c-divider); gap: 10px; padding: 14px 0; }
article span { font-size: 14px; }
article a { text-decoration: none; overflow-wrap: anywhere; }
article a:hover { text-decoration: underline; }
small { display: block; color: var(--vp-c-text-2); font-size: 12px; }
.plan { font-size: 14px; text-align: right; }
@media(max-width: 740px) {
  article { grid-template-columns: 1fr auto; gap: 5px; }
  article div { grid-column: 1 / -1; grid-row: 2; }
  .bar span { flex: 1 0 100%; }
}
</style>

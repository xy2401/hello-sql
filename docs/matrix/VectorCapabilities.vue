<script setup lang="ts">
import { computed, ref } from 'vue';
import { withBase } from 'vitepress';
import DatabaseLogo from '../.vitepress/theme/components/DatabaseLogo.vue';
import { vectorProducts } from '../.vitepress/theme/data/vectorProducts';
import { data } from '../.vitepress/theme/data/vectorEvidence.data';

const filter = ref('');
const source = ref('');
const measured = ref(false);
const types = [...new Set(vectorProducts.map(product => product.access))];
const matches = computed(() => vectorProducts.filter(item =>
  (!source.value || item.access === source.value) &&
  (!measured.value || data.records[item.slug]) &&
  [item.name, item.slug, item.storage, item.order, item.requirement, evidenceLabel(item.slug)].join(' ')
    .toLowerCase().includes(filter.value.trim().toLowerCase())
));

function evidenceLabel(slug: string) {
  const record = data.records[slug];
  if (!record) return '未实测';
  if (record.method === 'ordinary-sql') return '普通 SQL 精算';
  return record.reports ? '排名与耗时' : '排名';
}

function reset() {
  filter.value = '';
  source.value = '';
  measured.value = false;
}
</script>

<template>
  <section class="vector-capabilities" aria-label="数据库向量能力筛选">
    <div class="vector-filters">
      <input v-model="filter" type="search" aria-label="筛选数据库或接口" placeholder="数据库名、接口或实测方式">
      <select v-model="source" aria-label="向量接入方式">
        <option value="">全部接入方式</option>
        <option v-for="type in types" :key="type">{{ type }}</option>
      </select>
      <label><input v-model="measured" type="checkbox"> 仅看电影实测</label>
      <button type="button" @click="reset">重置</button>
    </div>
    <p role="status">符合条件 {{ matches.length }} / {{ vectorProducts.length }} 款</p>
    <table v-if="matches.length">
      <thead><tr><th>数据库</th><th>表示与接口</th><th>版本与索引条件</th><th>电影验证</th></tr></thead>
      <tbody>
        <tr v-for="item in matches" :key="item.id">
          <td><a class="db-name" :href="withBase('/products/' + item.slug + '/vectors')">
            <DatabaseLogo :id="item.id" :size="21" />{{ item.name }}
          </a><span>{{ item.access }}</span></td>
          <td data-label="表示与接口">{{ item.storage }}<span>{{ item.order }}</span></td>
          <td data-label="版本与索引">{{ item.requirement }}</td>
          <td data-label="电影验证"><a v-if="data.records[item.slug]" :href="withBase('/products/' + item.slug + '/vectors#movies')">
            {{ evidenceLabel(item.slug) }}
          </a><span v-else>{{ evidenceLabel(item.slug) }}</span></td>
        </tr>
      </tbody>
    </table>
    <p v-else>没有匹配的记录。可以缩短关键词或清除筛选条件。</p>
  </section>
</template>

<style scoped>
.vector-capabilities { container-type: inline-size; }
.vector-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.vector-filters input[type="search"], .vector-filters select, .vector-filters button {
  border: 1px solid var(--vp-c-divider);
  border-radius: 7px;
  padding: 7px 10px;
  max-width: 100%;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
}
.vector-filters select { appearance: auto; }
.vector-filters input[type="checkbox"] { accent-color: var(--vp-c-brand-1); }
.vector-filters button { color: var(--vp-c-brand-1); font-weight: 600; }
.vector-filters :focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
.vector-capabilities td { vertical-align: top; }
.vector-capabilities td:nth-child(2) { min-width: 165px; overflow-wrap: anywhere; font-variant-ligatures: none; }
.vector-capabilities td:nth-child(3) { min-width: 160px; }
.vector-capabilities td:last-child { white-space: nowrap; }
.db-name { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.vector-capabilities td > span { display: block; color: var(--vp-c-text-2); font-size: 0.85rem; }
@container (max-width: 760px) {
  .vector-filters input[type="search"] { flex: 1 0 100%; }
  .vector-capabilities thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .vector-capabilities tbody { display: grid; gap: 12px; }
  .vector-capabilities tr { display: grid; gap: 8px; border: 1px solid var(--vp-c-divider); border-radius: 10px; padding: 14px; }
  .vector-capabilities td { padding: 0; border: 0; line-height: 1.5; }
  .vector-capabilities td:first-child { display: flex; align-items: center; justify-content: space-between; gap: 4px; flex-wrap: wrap; }
  .vector-capabilities td[data-label] { display: grid; grid-template-columns: 6em minmax(0, 1fr); gap: 0 6px; }
  .vector-capabilities td[data-label]::before { content: attr(data-label); color: var(--vp-c-text-2); }
  .vector-capabilities td[data-label] span { grid-column: 2; }
}
</style>

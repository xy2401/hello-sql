<template>
  <section class="result-pane">
    <div class="result-tabs" role="tablist" aria-label="运行输出">
      <button v-for="tab in tabs" :key="tab.id" type="button" role="tab" :aria-selected="activeTab === tab.id" :class="{ active: activeTab === tab.id }" @click="$emit('selectTab', tab.id)">{{ tab.label }}</button>
      <span class="result-spacer" />
      <button v-if="activeResult?.rows.length && activeTab === 'result' && !errorMessage" type="button" @click="$emit('downloadCsv', visibleRows)">导出 CSV</button>
      <button v-if="canExportDatabase" type="button" :disabled="busy" @click="$emit('downloadDatabase')">导出数据库</button>
    </div>

    <div v-if="activeTab === 'result'" class="result-content">
      <div v-if="errorMessage" class="query-error" role="alert"><strong>执行失败</strong><pre>{{ errorMessage }}</pre></div>
      <template v-else-if="activeResult">
        <div v-if="results.length > 1" class="result-switcher" role="group" aria-label="切换结果集">
          <button v-for="(item, index) in results" :key="index" type="button" :aria-pressed="index === resultIndex" :title="item.columns.map(column => column.name).join(', ')" @click="$emit('selectResult', index)">
            结果集 {{ index + 1 }}<span v-if="item.columns.length"> · {{ item.columns.at(-1)?.name }}</span>
          </button>
        </div>
        <div class="result-summary" role="status">
          <span>{{ activeResult.message || '执行完成' }}</span>
          <span>{{ sqliteBatch ? '本批次 ' : '' }}{{ activeResult.elapsedMs.toFixed(1) }} ms</span>
          <span v-if="activeResult.affectedRows !== undefined">影响 {{ activeResult.affectedRows }} 行</span>
          <span v-if="activeResult.truncated">结果已截断</span>
          <span v-if="filter">匹配 {{ visibleRows.length }} 行</span>
          <input v-if="activeResult.rows.length" v-model="filter" type="search" placeholder="筛选已显示的行" aria-label="筛选已显示的行" />
        </div>
        <ExecutionPlanViewer v-if="activeResult.sqlitePlan" :rows="activeResult.rows" />
        <ResultChart v-else :columns="activeResult.columns" :rows="visibleRows" />
        <div v-if="activeResult.columns.length" :key="resultIndex" class="result-table-wrap">
          <table class="result-table">
            <thead><tr>
              <th v-for="column in activeResult.columns" :key="column.name" :aria-sort="sortBy === column.name ? descending ? 'descending' : 'ascending' : 'none'">
                <button type="button" title="点击切换升序、降序和原顺序" @click="sortColumn(column.name)">
                  {{ column.name }}<span aria-hidden="true">{{ sortBy === column.name ? descending ? ' ↓' : ' ↑' : ' ↕' }}</span>
                </button>
              </th>
            </tr></thead>
            <tbody><tr v-for="(row, rowIndex) in visibleRows" :key="rowIndex"><td v-for="column in activeResult.columns" :key="column.name" :title="formatCell(row[column.name])"><code>{{ formatCell(row[column.name]) }}</code></td></tr></tbody>
          </table>
          <p v-if="!visibleRows.length" class="empty-state">{{ filter ? '没有匹配的行。' : '查询未返回数据行。' }}</p>
        </div>
        <p v-else class="empty-state">语句执行成功，没有返回数据行。</p>
      </template>
      <p v-else class="empty-state">运行查询或预览数据后，结果、消息和耗时会显示在这里。</p>
    </div>

    <div v-else-if="activeTab === 'history' || activeTab === 'saved'" class="history-list">
      <button v-for="item in activeTab === 'saved' ? saved : history" :key="item.time" type="button" @click="$emit('restoreHistory', item.source)">
        <time>{{ new Date(item.time).toLocaleTimeString() }}</time><code>{{ item.source }}</code>
      </button>
      <p v-if="activeTab === 'saved' && !saved.length" class="empty-state">在编辑器中点击「☆ 收藏」，把整段查询保存在当前浏览器。</p>
      <p v-if="activeTab === 'history' && !history.length" class="empty-state">当前浏览器还没有查询历史。</p>
    </div>

    <div v-else class="capabilities-grid">
      <div v-for="capability in capabilities" :key="capability.label"><span>{{ capability.label }}</span><strong>{{ capability.value }}</strong></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ExecutionResult, ResultTab } from '../../runtime/types';
import { compareResultText } from '../../runtime/resultSort';
import ExecutionPlanViewer from './ExecutionPlanViewer.vue';
import ResultChart from './ResultChart.vue';

const props = defineProps<{
  activeTab: ResultTab;
  activeResult?: ExecutionResult;
  results: ExecutionResult[];
  resultIndex: number;
  sqliteBatch: boolean;
  errorMessage: string;
  history: Array<{ source: string; time: number }>;
  saved: Array<{ source: string; time: number }>;
  capabilities: Array<{ label: string; value: string }>;
  canExportDatabase: boolean;
  busy: boolean;
}>();

defineEmits<{
  selectTab: [tab: ResultTab];
  selectResult: [index: number];
  restoreHistory: [source: string];
  downloadCsv: [rows: ExecutionResult['rows']];
  downloadDatabase: [];
}>();

const filter = ref('');
const sortBy = ref<string>();
const descending = ref(false);
const visibleRows = computed(() => {
  const key = sortBy.value;
  const needle = filter.value.trim().toLowerCase();
  const rows = props.activeResult?.rows ?? [];
  const filtered = needle
    ? rows.filter(row => Object.values(row).some(value => formatCell(value).toLowerCase().includes(needle)))
    : rows;
  if (!key) return filtered;
  return [...filtered].sort((left, right) => {
    const a = left[key], b = right[key];
    const delta = typeof a === 'number' && typeof b === 'number' ? a - b : compareResultText(formatCell(a), formatCell(b));
    return descending.value ? -delta : delta;
  });
});

function sortColumn(key: string) {
  if (sortBy.value === key && descending.value) sortBy.value = undefined;
  else {
    descending.value = sortBy.value === key;
    sortBy.value = key;
  }
}

watch(() => props.activeResult, () => {
  filter.value = '';
  sortBy.value = undefined;
  descending.value = false;
});

const tabs: Array<{ id: ResultTab; label: string }> = [
  { id: 'result', label: '结果' },
  { id: 'history', label: '历史' },
  { id: 'saved', label: '收藏' },
  { id: 'capabilities', label: '运行能力' },
];

function formatCell(value: unknown) {
  return value === null ? 'NULL' : typeof value === 'object' ? JSON.stringify(value) : String(value);
}
</script>

<style scoped>
.result-pane { min-height: 205px; border-top: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); }
.result-tabs, .result-switcher { display: flex; flex-wrap: wrap; min-height: 2.75rem; align-items: center; gap: .25rem; padding: .45rem .65rem; border-bottom: 1px solid var(--vp-c-divider); }
.result-switcher button { max-width: 13rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.result-switcher button[aria-pressed="true"] { color: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
button { border: 1px solid var(--vp-c-divider); border-radius: .42rem; padding: .36rem .58rem; background: var(--vp-c-bg); color: var(--vp-c-text-2); cursor: pointer; font-size: .7rem; font-weight: 700; }
button:hover:not(:disabled) { border-color: var(--vp-c-brand-2); color: var(--vp-c-brand-1); }
button:disabled { cursor: wait; opacity: .55; }
.result-tabs button { border-color: transparent; background: transparent; }
.result-tabs button.active { background: var(--sql-panel); color: var(--vp-c-brand-1); }
.result-spacer { flex: 1; }
.result-content { min-height: 160px; }
.result-summary { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; padding: .52rem .75rem; border-bottom: 1px solid var(--vp-c-divider); color: var(--vp-c-text-2); font-size: .73rem; }
.result-summary input { max-width: 100%; margin-left: auto; padding: .2rem .5rem; border: 1px solid var(--vp-c-divider); border-radius: .35rem; font-size: .74rem; color: var(--vp-c-text-1); }
.result-summary input:focus { border-color: var(--vp-c-brand-1); }
.result-table-wrap { max-height: 320px; overflow: auto; }
.result-table { width: 100%; margin: 0; border-collapse: collapse; font-size: .72rem; }
.result-table th { position: sticky; top: 0; z-index: 1; background: var(--sql-panel); text-align: left; }
.result-table th button { border: 0; padding: 0; font-size: inherit; background: transparent; }
.result-table th button span { color: var(--vp-c-brand-1); }
.result-table th, .result-table td { max-width: 340px; border: 1px solid var(--vp-c-divider); padding: .48rem .62rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.result-table code { background: transparent; font-size: .69rem; }
.empty-state { margin: 0; padding: 1.2rem; color: var(--vp-c-text-3); font-size: .76rem; text-align: center; }
.query-error { margin: .75rem; padding: .75rem; border: 1px solid var(--sql-danger-border); border-radius: .55rem; background: var(--sql-danger-bg); color: var(--sql-danger); }
.query-error pre { margin: .4rem 0 0; overflow: auto; background: transparent; color: inherit; white-space: pre-wrap; }
.history-list { display: grid; max-height: 300px; overflow: auto; }
.history-list button { display: grid; grid-template-columns: 85px minmax(0, 1fr); gap: .7rem; border: 0; border-bottom: 1px solid var(--vp-c-divider); border-radius: 0; padding: .65rem .8rem; text-align: left; }
.history-list code { overflow: hidden; background: transparent; text-overflow: ellipsis; white-space: nowrap; }
.capabilities-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .6rem; padding: .8rem; }
.capabilities-grid div { padding: .7rem; border-radius: .55rem; background: var(--sql-panel); }
.capabilities-grid span { display: block; color: var(--vp-c-text-3); font-size: .64rem; }
.capabilities-grid strong { font-size: .75rem; }
</style>

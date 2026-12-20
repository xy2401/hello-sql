<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue';
import { withBase } from 'vitepress';
import {
  formatSampleCell,
  formatSampleDuration,
  formatSampleMetric,
  parseSampleDataset,
  sampleResultTable,
  sampleStatusLabels,
  withSupplement,
  type SampleSupplement,
  type SampleDataset,
  type SampleLanguage,
} from '../data/sampleData';
import { availableView, sampleSelection, sampleUrl, type SampleLinks, type SampleView } from '../data/sampleNavigation';
import SampleQueryCode from './SampleQueryCode.vue';

const LANGUAGE_LABELS: Record<SampleLanguage, string> = {
  javascript: 'JavaScript',
  sql: 'SQL',
  json: 'JSON DSL',
  cypher: 'Cypher',
  cql: 'CQL',
  flux: 'Flux',
  redis: 'CLI 命令',
};

const props = defineProps<{ datasetUrl: string; supplement?: SampleSupplement }>();
const uid = useId();
const dataset = shallowRef<SampleDataset>();
const loading = ref(true);
const error = ref('');
const search = ref('');
const category = ref('');
const selectedId = ref('');
const view = ref<SampleView>('table');
const syntaxLinks = shallowRef<SampleLinks>({});
const page = ref(1);
const pageSize = 10;
const copyMessage = ref('');
let request: AbortController | undefined;
let mounted = false;
let pagePath = '';

const categories = computed(() => [...new Set(dataset.value?.examples.map(item => item.category) ?? [])]);
const filtered = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  return (dataset.value?.examples ?? []).filter(item => (!category.value || item.category === category.value)
    && (!keyword || [item.title, item.operation, item.query, ...item.notes].join(' ').toLowerCase().includes(keyword)));
});
const selected = computed(() => filtered.value.find(item => item.id === selectedId.value));
const isSupplement = (id: string) => props.supplement?.examples.some(item => item.id === id);
const supplementSource = computed(() => selected.value && isSupplement(selected.value.id) ? props.supplement : undefined);
const recordedCount = computed(() => dataset.value?.examples.filter(item => item.status === 'passed').length ?? 0);
const table = computed(() => selected.value?.status === 'passed' ? sampleResultTable(selected.value.result!) : { columns: [], rows: [] });
const pageCount = computed(() => Math.max(1, Math.ceil(table.value.rows.length / pageSize)));
const visibleRows = computed(() => table.value.rows.slice((page.value - 1) * pageSize, page.value * pageSize));
const json = computed(() => selected.value?.status === 'passed' ? JSON.stringify(selected.value.result, null, 2) : '');
const execution = computed(() => selected.value?.status === 'passed' ? selected.value.execution : undefined);
const planDisplay = computed(() => {
  const plan = execution.value?.plan;
  if (plan === undefined) return null;
  return typeof plan === 'string'
    ? { code: plan, language: 'text' as const }
    : { code: JSON.stringify(plan, null, 2), language: 'json' as const };
});
const queryLanguageLabel = computed(() => (dataset.value ? LANGUAGE_LABELS[dataset.value.language] : 'SQL'));
const syntaxLink = computed(() => selected.value && syntaxLinks.value[selected.value.id]);
const queryDisplay = computed(() => {
  const query = selected.value?.query ?? '';
  const lang = dataset.value?.language;
  if (lang === 'json') return { code: query.trim(), comments: '' };
  const pattern = lang === 'sql' || lang === 'cql'
    ? /^(?:[ \t]*--[^\r\n]*(?:\r?\n|$))+/
    : lang === 'redis'
      ? /^(?:[ \t]*#[^\r\n]*(?:\r?\n|$))+/
      : /^(?:[ \t]*\/\/[^\r\n]*(?:\r?\n|$))+/;
  const comments = query.match(pattern)?.[0] ?? '';
  return { code: query.slice(comments.length).trim(), comments: comments.trim() };
});

watch(filtered, items => {
  if (!items.some(item => item.id === selectedId.value)) selectedId.value = items[0]?.id ?? '';
});
watch(selected, () => {
  page.value = 1;
  copyMessage.value = '';
});
watch([selected, view], ([item, requested]) => {
  // Skip transitional renders while loading another dataset or leaving this page.
  if (!mounted || !dataset.value || window.location.pathname !== pagePath) return;
  view.value = availableView(item, requested);
  const url = sampleUrl(window.location.href, item, view.value);
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
});

function restoreSelection() {
  if (!dataset.value || window.location.pathname !== pagePath) return;
  const initial = sampleSelection(dataset.value, new URLSearchParams(window.location.search));
  search.value = '';
  category.value = '';
  selectedId.value = initial.id;
  view.value = initial.view;
}

async function load() {
  request?.abort();
  const current = new AbortController();
  request = current;
  loading.value = true;
  error.value = '';
  dataset.value = undefined;
  pagePath = window.location.pathname;
  try {
    const [response, { default: syntax }] = await Promise.all([
      fetch(withBase(props.datasetUrl), { signal: current.signal, cache: 'no-cache' }),
      import('../data/sampleSyntax.json'),
    ]);
    if (!response.ok) throw new Error(`示例数据请求失败（HTTP ${response.status}）。`);
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('示例数据响应不是 JSON。');
    const value = withSupplement(parseSampleDataset(await response.json()), props.supplement);
    if (request !== current || current.signal.aborted) return;
    const chapters = (syntax as Record<string, SampleLinks>)[value.id];
    if (!chapters || value.examples.some(item => !Object.hasOwn(chapters, item.id))) {
      throw new Error('案例数据与语法章节目录不一致，请刷新后重试。');
    }
    syntaxLinks.value = chapters;
    dataset.value = value;
    restoreSelection();
  } catch (cause) {
    if (request === current && !current.signal.aborted) error.value = cause instanceof Error ? cause.message : '示例数据读取失败。';
  } finally {
    if (request === current) loading.value = false;
  }
}

function adjacent(offset: number) {
  const index = filtered.value.findIndex(item => item.id === selectedId.value);
  const next = filtered.value[index + offset];
  if (next) selectedId.value = next.id;
}

async function copy(target: 'query' | 'result' | 'plan') {
  if (!selected.value) return;
  try {
    const text = target === 'query'
      ? selected.value.query
      : target === 'plan'
        ? (planDisplay.value?.code ?? '')
        : json.value;
    await navigator.clipboard.writeText(text);
    copyMessage.value = target === 'query'
      ? '已复制查询语句。'
      : target === 'plan'
        ? '已复制执行计划。'
        : '已复制完整 JSON。';
  } catch {
    copyMessage.value = '复制失败，可直接选择内容复制。';
  }
}

onMounted(() => {
  mounted = true;
  window.addEventListener('popstate', restoreSelection);
  void load();
});
watch(() => props.datasetUrl, () => { if (mounted) void load(); });
onBeforeUnmount(() => {
  mounted = false;
  request?.abort();
  window.removeEventListener('popstate', restoreSelection);
});
</script>

<template>
  <ClientOnly>
    <section class="sample-workbench" aria-label="示例查询与结果">
      <p v-if="loading" class="sample-empty" role="status">正在读取查询与采集结果…</p>
      <div v-else-if="error" class="sample-error" role="alert">
        <strong>示例数据读取失败</strong><p>{{ error }}</p><button type="button" @click="load">重新读取</button>
      </div>
      <template v-else-if="dataset">
        <header class="sample-header">
          <h2 :title="dataset.description">{{ dataset.title }}</h2>
          <span class="sample-recording">已采集 {{ recordedCount }} / {{ dataset.examples.length }}<template v-if="supplement"> · 含 {{ supplement.examples.length }} 项补测</template></span>
        </header>

        <div class="sample-filters">
          <label :for="`${uid}-search`"><span class="sample-sr-only">查找操作</span><input :id="`${uid}-search`" v-model="search" type="search" placeholder="搜索标题、语句或备注" /></label>
          <label :for="`${uid}-category`"><span class="sample-sr-only">操作分类</span><select :id="`${uid}-category`" v-model="category"><option value="">全部分类</option><option v-for="item in categories" :key="item" :value="item">{{ item }}</option></select></label>
          <label :for="`${uid}-example`" class="sample-example-select"><span class="sample-sr-only">操作示例</span><select :id="`${uid}-example`" v-model="selectedId" :disabled="!filtered.length"><option v-if="!filtered.length" value="">没有匹配的操作</option><option v-for="item in filtered" :key="item.id" :value="item.id">{{ item.title }}{{ isSupplement(item.id) ? ' · 补测' : item.status === 'passed' ? '' : ` · ${sampleStatusLabels[item.status]}` }}</option></select></label>
          <div class="sample-step"><button type="button" aria-label="上一个操作" :disabled="!selected || selected.id === filtered[0]?.id" @click="adjacent(-1)">←</button><button type="button" aria-label="下一个操作" :disabled="!selected || selected.id === filtered[filtered.length - 1]?.id" @click="adjacent(1)">→</button></div>
        </div>

        <div v-if="selected" class="sample-panels">
          <section class="sample-pane" aria-label="查询条件与备注">
            <div class="sample-pane-heading"><div class="sample-pane-label"><h3>查询条件</h3><span>{{ queryLanguageLabel }}<template v-if="selected.operation"> · {{ selected.operation }}</template></span><code v-if="selected.namespace">{{ selected.namespace }}</code></div><div class="sample-result-actions"><a v-if="syntaxLink" class="sample-doc-link" :href="withBase(syntaxLink.href)">{{ syntaxLink.label }} →</a><button type="button" @click="copy('query')">复制语句</button></div></div>
            <SampleQueryCode :code="queryDisplay.code" :language="dataset.language" label="查询条件（只读）" />
            <div v-if="selected.notes.length" class="sample-notes"><strong>备注</strong><div><span v-for="note in selected.notes" :key="note">{{ note }}</span></div></div>
          </section>

          <section class="sample-pane" aria-label="已采集的查询结果">
            <div class="sample-pane-heading"><div class="sample-pane-label"><h3>查询结果</h3><span class="sample-status" :class="selected.status">{{ supplementSource ? '补测通过' : sampleStatusLabels[selected.status] }}</span><span v-if="selected.status === 'passed'">{{ table.rows.length }} 行 · {{ table.columns.length }} 列</span><span v-if="execution?.durationMs !== undefined" class="sample-duration" title="容器内实测执行耗时">{{ formatSampleDuration(execution.durationMs) }}</span></div><div class="sample-result-actions"><div class="sample-view-switch" role="group" aria-label="结果视图"><button type="button" :aria-pressed="view === 'table'" :disabled="selected.status !== 'passed'" @click="view = 'table'">表格</button><button type="button" :aria-pressed="view === 'json'" :disabled="selected.status !== 'passed'" @click="view = 'json'">JSON</button><button v-if="planDisplay" type="button" :aria-pressed="view === 'plan'" @click="view = 'plan'">执行计划</button></div><button v-if="selected.status === 'passed'" type="button" @click="copy(view === 'plan' && planDisplay ? 'plan' : 'result')">{{ view === 'plan' && planDisplay ? '复制计划' : '复制 JSON' }}</button></div></div>
            <div v-if="supplementSource" class="sample-execution-meta" aria-label="补测来源">
              <strong>{{ supplementSource.engine }}</strong>
              <span>{{ supplementSource.capturedAt.slice(0, 10) }} · 原批次已跳过</span>
              <a href="#search-capture">核对实测范围</a>
            </div>
            <div v-if="execution && (execution.summary || execution.metrics?.length)" class="sample-execution-meta" aria-label="执行计划摘要与指标">
              <span v-if="execution.summary" class="sample-exec-summary">{{ execution.summary }}</span>
              <span v-for="metric in execution.metrics" :key="metric.label" class="sample-exec-metric"><strong>{{ metric.label }}</strong> {{ formatSampleMetric(metric) }}</span>
            </div>
            <template v-if="selected.status === 'passed'">
              <template v-if="view === 'table'">
                <div v-if="table.rows.length" class="sample-table-scroll" tabindex="0" aria-label="查询结果表格，可横向滚动">
                  <table class="sample-result-table"><thead><tr><th scope="col" class="sample-row-number">#</th><th v-for="column in table.columns" :key="column.id" scope="col">{{ column.label }}</th></tr></thead><tbody><tr v-for="(row, index) in visibleRows" :key="index"><th scope="row" class="sample-row-number">{{ (page - 1) * pageSize + index + 1 }}</th><td v-for="(value, columnIndex) in row" :key="table.columns[columnIndex].id"><code :title="formatSampleCell(value)">{{ formatSampleCell(value) }}</code></td></tr></tbody></table>
                </div>
                <p v-else class="sample-empty">这项查询返回空数组（[]），没有数据行。</p>
                <div v-if="table.rows.length > pageSize" class="sample-pagination"><button type="button" :disabled="page === 1" @click="page--">上一页</button><span aria-live="polite">第 {{ page }} / {{ pageCount }} 页 · 共 {{ table.rows.length }} 行</span><button type="button" :disabled="page === pageCount" @click="page++">下一页</button></div>
              </template>
              <SampleQueryCode v-else-if="view === 'plan' && planDisplay" :code="planDisplay.code" :language="planDisplay.language" label="查询执行计划（只读）" />
              <SampleQueryCode v-else :code="json" language="json" label="完整查询结果 JSON（只读）" />
            </template>
            <div v-else class="sample-unrecorded"><strong>{{ sampleStatusLabels[selected.status] }}，没有可展示的成功结果。</strong><details v-if="selected.reason"><summary>查看采集记录</summary><pre>{{ selected.reason }}</pre></details></div>
          </section>
        </div>
        <p v-else class="sample-empty">没有匹配的操作，请调整搜索词或分类。</p>

        <div class="sample-footer"><span>已保存的采集结果 · 嵌套内容见 JSON · — 表示缺少字段</span><span role="status" aria-live="polite">{{ copyMessage }}</span></div>
        <details class="sample-source"><summary>采集来源与许可<span>{{ supplementSource?.engine ?? dataset.source.engine }} · {{ (supplementSource?.capturedAt ?? dataset.source.recordedAt).slice(0, 10) }}</span></summary><p v-if="supplementSource">本项使用独立采集的查询结果。原始语句与许可来自下列来源。</p><p><a :href="dataset.source.url" target="_blank" rel="noopener noreferrer">{{ dataset.source.label }}</a></p><p v-if="dataset.source.repository">上游：<a :href="dataset.source.repository" target="_blank" rel="noopener noreferrer">{{ dataset.source.repository }}</a><br />提交：<code>{{ dataset.source.commit }}</code></p><p v-if="dataset.source.license">许可：<a v-if="dataset.source.licenseUrl" :href="withBase(dataset.source.licenseUrl)" target="_blank" rel="noopener noreferrer">{{ dataset.source.license }}</a><span v-else>{{ dataset.source.license }}</span></p><p v-if="dataset.source.note">{{ dataset.source.note }}</p><template v-if="queryDisplay.comments"><strong>当前语句注释（复制语句时一并保留）</strong><pre>{{ queryDisplay.comments }}</pre></template></details>
      </template>
    </section>
  </ClientOnly>
</template>

<style scoped>
.sample-workbench { margin: 12px 0; overflow: hidden; border: 1px solid var(--sql-line); border-radius: 8px; background: var(--vp-c-bg); }
.sample-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 12px; background: var(--sql-panel); }
.sample-header h2 { margin: 0; border: 0; padding: 0; font-size: 15px; line-height: 1.5; }
.sample-recording { flex-shrink: 0; font-size: 11px; color: var(--vp-c-brand-1); }
.sample-filters { display: grid; grid-template-columns: minmax(130px, .8fr) 108px minmax(180px, 1.4fr) auto; align-items: center; gap: 8px; padding: 8px 12px; border-block: 1px solid var(--sql-line); }
label { display: block; min-width: 0; color: var(--vp-c-text-2); font-size: 12px; }
.sample-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
input, select { width: 100%; min-width: 0; height: 32px; border: 1px solid var(--vp-c-divider); border-radius: 5px; padding: 0 8px; background: var(--vp-c-bg); color: var(--vp-c-text-1); font: inherit; }
select { padding-right: 25px; }
button { border: 1px solid var(--vp-c-divider); border-radius: 5px; padding: 3px 8px; background: var(--vp-c-bg); color: var(--vp-c-text-2); font-size: 12px; line-height: 1.6; cursor: pointer; white-space: nowrap; }
button:hover:not(:disabled) { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
button:disabled { cursor: default; opacity: .4; }
button:focus-visible, input:focus-visible, select:focus-visible, .sample-table-scroll:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
.sample-step { display: flex; gap: 4px; }
.sample-step button { width: 32px; height: 32px; }
.sample-panels { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
.sample-pane { min-width: 0; }
.sample-pane + .sample-pane { border-top: 1px solid var(--sql-line); }
.sample-pane-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 40px; padding: 6px 12px; border-bottom: 1px solid var(--sql-line); }
.sample-pane-label { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; min-width: 0; }
.sample-pane-heading h3 { margin: 0; font-size: 13px; line-height: 1.5; }
.sample-pane-heading span, .sample-pane-heading code { color: var(--vp-c-text-2); font-size: 11px; }
.sample-pane-heading code { overflow-wrap: anywhere; padding: 0; background: transparent; }
.sample-pane-heading .sample-duration { border: 1px solid var(--vp-c-divider); border-radius: 999px; padding: 0 7px; background: var(--sql-panel); color: var(--vp-c-text-1); font-family: var(--vp-font-family-mono); font-size: 11px; line-height: 1.6; }
.sample-execution-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 6px 12px; border-bottom: 1px solid var(--sql-line); background: var(--sql-panel); color: var(--vp-c-text-2); font-size: 11px; line-height: 1.6; }
.sample-exec-summary { color: var(--vp-c-text-1); font-family: var(--vp-font-family-mono); font-weight: 600; }
.sample-exec-metric { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--vp-c-divider); border-radius: 4px; padding: 0 6px; background: var(--vp-c-bg); }
.sample-exec-metric strong { color: var(--vp-c-text-2); font-weight: 500; }
.sample-notes { display: flex; gap: 10px; border-top: 1px solid var(--sql-line); padding: 7px 12px; color: var(--vp-c-text-2); font-size: 12px; line-height: 1.65; }
.sample-notes strong { flex-shrink: 0; color: var(--vp-c-text-1); font-weight: 600; }
.sample-notes span + span::before { content: ' '; white-space: pre; }
.sample-result-actions { display: flex; flex-shrink: 0; align-items: center; gap: 8px; }
.sample-doc-link { display: inline-flex; align-items: center; border: 1px solid var(--sql-line); border-radius: 5px; padding: 3px 8px; background: var(--sql-panel); color: var(--vp-c-brand-1); font-size: 12px; line-height: 1.6; text-decoration: none; white-space: nowrap; }
.sample-doc-link:hover { border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
.sample-view-switch { display: flex; gap: 3px; }
.sample-view-switch button[aria-pressed="true"] { border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); }
.sample-pane-heading .sample-status.passed { color: var(--sql-status-ready); }
.sample-pane-heading .sample-status.skipped { color: var(--sql-warning-text); }
.sample-table-scroll { max-height: 400px; overflow: auto; }
.sample-result-table { display: table; width: max-content; min-width: 100%; margin: 0; overflow: visible; border-collapse: collapse; font-size: 12px; }
.sample-result-table th, .sample-result-table td { border: 1px solid var(--sql-line); padding: 6px 10px; text-align: left; line-height: 1.5; }
.sample-result-table th { position: sticky; top: 0; z-index: 1; background: var(--sql-panel); white-space: nowrap; }
.sample-result-table .sample-row-number { width: 38px; color: var(--vp-c-text-3); font-weight: 400; }
.sample-result-table td code { display: block; max-width: 240px; overflow: hidden; padding: 0; background: transparent; color: var(--vp-c-text-1); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.sample-result-table tbody th { position: static; }
.sample-pagination { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 7px 12px; font-size: 12px; color: var(--vp-c-text-2); }
.sample-unrecorded { padding: 14px 12px; font-size: 12px; line-height: 1.7; }
.sample-unrecorded strong { color: var(--sql-warning-text); }
.sample-unrecorded p { color: var(--vp-c-text-2); line-height: 1.8; }
.sample-unrecorded pre { overflow: auto; white-space: pre-wrap; font-size: 12px; }
.sample-empty { margin: 0; padding: 20px 12px; color: var(--vp-c-text-2); text-align: center; font-size: 12px; }
.sample-error { margin: 20px; padding: 18px; border-radius: 8px; background: var(--sql-danger-bg); color: var(--sql-danger); font-size: 13px; }
.sample-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; padding: 5px 12px; border-top: 1px solid var(--sql-line); color: var(--vp-c-text-3); font-size: 11px; line-height: 1.6; }
.sample-source { border-top: 1px solid var(--sql-line); padding: 6px 12px; font-size: 11px; }
.sample-source summary { cursor: pointer; color: var(--vp-c-text-2); }
.sample-source summary span { margin-left: 12px; color: var(--vp-c-text-3); }
.sample-source p { margin: 8px 0; overflow-wrap: anywhere; line-height: 1.7; }
.sample-source pre { margin: 6px 0 0; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 11px; }
@media (max-width: 760px) { .sample-filters { grid-template-columns: minmax(0, 1fr) 108px; }.sample-example-select { grid-column: 1; }.sample-step { justify-content: flex-end; } }
@media (max-width: 560px) { .sample-pane-heading { flex-wrap: wrap; }.sample-source summary span { display: block; margin-left: 0; } }
</style>

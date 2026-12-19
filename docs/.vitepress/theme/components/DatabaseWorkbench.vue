<template>
  <ClientOnly>
    <section class="db-workbench" :aria-label="workbenchTitle">
      <header class="workbench-header">
        <div class="workbench-identity">
          <DatabaseLogo :id="metadata.brandId" :size="32" />
          <div><p>{{ metadata.runtime }}</p><h3>{{ workbenchTitle }}</h3></div>
        </div>
        <span class="runtime-status" :class="statusClass" role="status" aria-live="polite"><i />{{ statusText }}</span>
      </header>

      <div v-if="runtimeWarning" class="runtime-warning" :role="connectionState === 'failed' ? 'alert' : 'status'">
        <span>{{ runtimeWarning }}</span>
        <button v-if="connectionState === 'failed'" type="button" :disabled="busy" @click="initializeClient">重新连接</button>
      </div>

      <div class="manager-shell">
        <div class="workbench-center">
          <div class="main-tabs" role="tablist" aria-label="数据库工作区">
            <button type="button" role="tab" :aria-selected="activeView === 'overview'" :class="{ active: activeView === 'overview' }" @click="showOverview">
              {{ selectedNode ? `对象 · ${selectedNode.name}` : '数据库概览' }}
            </button>
            <div v-for="tab in queries" :key="tab.id" class="query-tab">
              <button type="button" role="tab" :aria-selected="activeView === 'query' && tab.id === query.id" :class="{ active: activeView === 'query' && tab.id === query.id }" @click="activateQuery(tab.id)">查询 {{ tab.id }}</button>
              <button v-if="queries.length > 1" type="button" class="close-tab" :aria-label="`关闭查询 ${tab.id}`" :disabled="busy" @click="closeQuery(tab)">×</button>
            </div>
            <button type="button" aria-label="新建查询" title="新建查询" @click="newQuery()">＋</button>
            <span />
            <small>{{ metadata.editorLanguage === 'javascript' ? 'JavaScript API' : metadata.editorLanguage.toUpperCase() }}</small>
          </div>

          <div class="workbench-upper">
            <WorkbenchOverview
              v-if="activeView === 'overview'"
              :metadata="metadata"
              :selected-node="selectedNode"
              :status-text="statusText"
              :status-class="statusClass"
              :schema-count="schema.length"
              :schema="schema"
              :editor-label="editorLabel"
              :persistence-label="persistenceLabel"
              :persist-locally="persistLocally"
              :workspace-id="workspaceId"
              :can-export-database="canExportDatabase"
              :busy="busy"
              :ready="ready"
              @insert-query="insertObjectQuery"
              @preview="previewObject"
              @set-persistence="setPersistence"
              @set-workspace="setWorkspace"
              @import-file="importSelectedFile"
              @export-database="downloadDatabase"
              @refresh="refreshSchema"
              @reset="resetWorkspace"
            />

            <section v-else class="query-pane">
              <div class="pane-toolbar">
                <div>
                  <select v-if="examples.length" :value="query.exampleId ?? ''" :disabled="busy" aria-label="载入示例" @change="chooseExample">
                    <option value="">默认查询</option>
                    <option v-for="example in examples" :key="example.id" :value="example.id">{{ example.title }}</option>
                  </select>
                  <span v-else>{{ editorLabel }}</span>
                  <small>Ctrl/⌘ + Enter 运行{{ hasSelection ? '选区' : '全部' }} · 最多展示 1,000 行</small>
                </div>
                <div class="toolbar-actions">
                  <a v-if="query.exampleId && selectedEngine === 'sqlite'" :href="withBase('/reference/learn/' + query.exampleId)">查看教程</a>
                  <a v-if="query.exampleId && selectedEngine === 'surrealdb'" :href="withBase('/reference/surrealdb')">查看教程</a>
                  <button type="button" :disabled="!query.source.trim()" :aria-pressed="isSaved" @click="toggleSaved">{{ isSaved ? '★ 已收藏' : '☆ 收藏' }}</button>
                  <button v-if="metadata.editorLanguage === 'sql'" type="button" title="按 SQL 主要子句换行" @click="formatQuery">格式化</button>
                  <button type="button" :disabled="busy" @click="restoreDefaultQuery">恢复示例</button>
                  <button v-if="metadata.editorLanguage === 'sql'" type="button" title="Ctrl/⌘ + Shift + Enter" :disabled="busy || !ready" @click="runQuery('statement')">运行当前语句</button>
                  <button class="run-button" type="button" :disabled="busy || !ready" @click="runQuery()">
                    {{ busy ? '处理中…' : hasSelection ? '▶ 运行选区' : '▶ 运行' }}
                  </button>
                </div>
              </div>
              <div ref="editorHost" class="query-editor" />
            </section>
          </div>

          <WorkbenchResultPanel
            :active-tab="activeResultTab"
            :active-result="activeResult"
            :results="query.results"
            :result-index="query.index"
            :sqlite-batch="selectedEngine === 'sqlite'"
            :error-message="query.error"
            :history="history"
            :saved="saved"
            :capabilities="capabilityRows"
            :can-export-database="canExportDatabase && ready"
            :busy="busy"
            @select-tab="activeResultTab = $event"
            @select-result="query.index = $event"
            @restore-history="restoreHistory"
            @download-csv="downloadCsv"
            @download-database="downloadDatabase"
          />
        </div>
      </div>
    </section>
  </ClientOnly>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import { Compartment, EditorState } from '@codemirror/state';
import { autocompletion } from '@codemirror/autocomplete';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { PostgreSQL, SQLite, sql } from '@codemirror/lang-sql';
import { javascript } from '@codemirror/lang-javascript';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { useData, withBase } from 'vitepress';
import { defaultSources, engineCatalog } from '../data/engineCatalog';
import { EngineWorkerClient } from '../runtime/EngineWorkerClient';
import { connectWorkbenchSidebar, workbenchSidebarState } from '../runtime/workbenchSidebar';
import { buildObjectPreviewSource } from '../runtime/workbenchQueries';
import { workbenchExample, workbenchExamples } from '../runtime/workbenchExamples';
import { postgresStatementAt, sqlLineBreaks } from '../runtime/sqlStatement';
import type { EngineId, EngineStatus, ExecutionResult, ResultTab, SchemaNode } from '../runtime/types';
import WorkbenchOverview from './workbench/WorkbenchOverview.vue';
import WorkbenchResultPanel from './workbench/WorkbenchResultPanel.vue';
import DatabaseLogo from './DatabaseLogo.vue';

const props = withDefaults(defineProps<{
  engine?: EngineId;
  title?: string;
  initialSource?: string;
  allowEngineSwitch?: boolean;
}>(), {
  engine: 'sqlite',
  allowEngineSwitch: false,
});

const { isDark } = useData();

const selectedEngine = ref<EngineId>(props.engine);
const persistLocally = ref(false);
const workspaceId = ref('main');
const busy = ref(false);
const ready = ref(false);
const connectionState = ref<'idle' | 'connecting' | 'ready' | 'failed'>('idle');
const runtimeWarning = ref('');
const explorerMessage = ref('');
interface QueryTab {
  id: number;
  exampleId?: string;
  source: string;
  initial: string;
  results: ExecutionResult[];
  index: number;
  error: string;
}

function createTab(id: number, initial: string, exampleId?: string): QueryTab {
  return { id, initial, exampleId, source: initial, results: [], index: 0, error: '' };
}
function defaultSource(engine: EngineId) {
  return engine === props.engine && props.initialSource ? props.initialSource : defaultSources[engine];
}

const sessions = new Map<EngineId, { queries: QueryTab[]; activeId: number }>();
const queries = ref([createTab(1, defaultSource(props.engine))]);
const activeId = ref(1);
const query = computed(() => queries.value.find(tab => tab.id === activeId.value)!);
const examples = computed(() => workbenchExamples(selectedEngine.value));
const hasSelection = ref(false);
const schema = ref<SchemaNode[]>([]);
const sidebarBound = ref(false);
const selectedNode = ref<SchemaNode>();
const activeView = ref<'overview' | 'query'>('overview');
const activeResultTab = ref<ResultTab>('result');
const editorHost = ref<HTMLElement>();
const history = ref<Array<{ source: string; time: number }>>([]);
const saved = ref<Array<{ source: string; time: number }>>([]);
const isSaved = computed(() => saved.value.some(item => item.source === query.value.source));
let editor: EditorView | undefined;
let disconnectSidebar: (() => void) | undefined;
let client: EngineWorkerClient | undefined;
const editorTheme = new Compartment();
const language = new Compartment();

const metadata = computed(() => engineCatalog[selectedEngine.value]);
const workbenchTitle = computed(() => props.title || `${metadata.value.label} 数据库工作台`);
const editorLabel = computed(() => metadata.value.editorLanguage === 'javascript' ? 'JavaScript / IndexedDB' : metadata.value.editorLanguage === 'surrealql' ? 'SurrealQL' : 'SQL 查询');
const statusText = computed(() => connectionState.value === 'failed' ? '连接失败' : connectionState.value === 'connecting' ? '连接中' : busy.value ? '运行中' : ready.value ? '已连接' : '等待初始化');
const statusClass = computed(() => connectionState.value === 'failed' ? 'failed' : busy.value ? 'busy' : ready.value ? 'ready' : 'idle');
const activeResult = computed(() => query.value.results[query.value.index]);
const canExportDatabase = computed(() => ['sqlite', 'pglite', 'indexeddb'].includes(selectedEngine.value));
const persistenceLabel = computed(() => persistLocally.value ? metadata.value.capabilities.persistenceLabel : '内存工作区');
const capabilityRows = computed(() => [
  { label: '持久化', value: metadata.value.capabilities.persistence ? metadata.value.capabilities.persistenceLabel : '仅内存' },
  { label: '事务', value: metadata.value.capabilities.transactions ? '支持' : '不支持' },
  { label: '执行计划', value: metadata.value.capabilities.explain ? '支持' : '不支持' },
  { label: '导入', value: metadata.value.capabilities.importFormats.join(' / ') || '不提供' },
  { label: '导出', value: metadata.value.capabilities.exportFormats.join(' / ') || '结果 CSV' },
  { label: '隔离', value: 'Dedicated Worker' },
]);

function createEditorTheme(dark: boolean) {
  const palette = dark ? {
    keyword: '#d8b4fe', string: '#86efac', literal: '#fcd34d', comment: '#94a3b8', variable: '#dbeafe', type: '#67e8f9',
  } : {
    keyword: '#7e22ce', string: '#15803d', literal: '#a16207', comment: '#64748b', variable: '#1e3a8a', type: '#0e7490',
  };
  const highlightStyle = HighlightStyle.define([
    { tag: tags.keyword, color: palette.keyword, fontWeight: '600' },
    { tag: [tags.string, tags.special(tags.string)], color: palette.string },
    { tag: [tags.number, tags.bool, tags.null], color: palette.literal },
    { tag: [tags.comment, tags.lineComment, tags.blockComment], color: palette.comment, fontStyle: 'italic' },
    { tag: [tags.variableName, tags.propertyName], color: palette.variable },
    { tag: tags.typeName, color: palette.type },
  ]);
  return [
    syntaxHighlighting(highlightStyle),
    EditorView.theme({
      '&': { height: '100%', backgroundColor: 'var(--sql-editor-bg)', color: 'var(--sql-editor-text)', fontSize: '13.5px' },
      '.cm-content': { padding: '14px 0', caretColor: 'var(--sql-editor-caret)', fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace' },
      '.cm-line': { padding: '0 16px' },
      '.cm-gutters': { backgroundColor: 'var(--sql-editor-gutter-bg)', color: 'var(--sql-editor-gutter-text)', border: 'none' },
      '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--sql-editor-active-line)' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--sql-editor-selection) !important' },
      '.cm-scroller': { scrollbarColor: 'var(--sql-scrollbar-thumb) var(--sql-scrollbar-track)' },
      '.cm-scroller::-webkit-scrollbar': { width: '10px', height: '10px' },
      '.cm-scroller::-webkit-scrollbar-track': { background: 'var(--sql-scrollbar-track)' },
      '.cm-scroller::-webkit-scrollbar-thumb': { background: 'var(--sql-scrollbar-thumb)', borderRadius: '999px', border: '2px solid var(--sql-scrollbar-track)' },
      '&.cm-focused': { outline: 'none' },
    }, { dark }),
  ];
}

function queryLanguage() {
  if (metadata.value.editorLanguage === 'javascript') return javascript();
  if (metadata.value.editorLanguage !== 'sql') return sql();
  return sql({
    dialect: selectedEngine.value === 'sqlite' ? SQLite : PostgreSQL,
    upperCaseKeywords: true,
    schema: Object.fromEntries(schema.value.map(node => [node.name, node.children?.map(column => column.name) ?? []])),
  });
}

function editorExtensions() {
  return [
    language.of(queryLanguage()),
    lineNumbers(),
    highlightActiveLine(),
    EditorView.contentAttributes.of({ 'aria-label': editorLabel.value }),
    EditorView.lineWrapping,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) query.value.source = update.state.doc.toString();
      hasSelection.value = !update.state.selection.main.empty;
    }),
    keymap.of([
      { key: 'Mod-Enter', run: () => { void runQuery(); return true; } },
      { key: 'Mod-Shift-Enter', run: () => {
        if (metadata.value.editorLanguage !== 'sql') return false;
        void runQuery('statement');
        return true;
      } },
    ]),
    metadata.value.editorLanguage === 'sql' ? autocompletion({ maxRenderedOptions: 10 }) : [],
    editorTheme.of(createEditorTheme(isDark.value)),
  ];
}

function createEditor(source: string) {
  editor?.destroy();
  editor = undefined;
  hasSelection.value = false;
  if (!editorHost.value) return;
  editor = new EditorView({ state: EditorState.create({ doc: source, extensions: editorExtensions() }), parent: editorHost.value });
}

async function initializeClient() {
  if (busy.value) return;
  busy.value = true;
  ready.value = false;
  connectionState.value = 'connecting';
  runtimeWarning.value = '';
  explorerMessage.value = '';
  clearResults();
  schema.value = [];
  try {
    await client?.close();
    client = new EngineWorkerClient(selectedEngine.value);
    const status = await client.init({
      persistence: persistLocally.value ? 'browser' : 'memory',
      workspaceId: workspaceId.value || 'main',
      seedId: 'lessons',
    });
    applyStatus(status);
    ready.value = true;
    connectionState.value = 'ready';
    await refreshSchema(false);
  } catch (error) {
    client?.dispose();
    client = undefined;
    ready.value = false;
    connectionState.value = 'failed';
    explorerMessage.value = `连接失败：${messageOf(error)}`;
    runtimeWarning.value = explorerMessage.value;
  } finally {
    busy.value = false;
  }
}

async function selectEngine(id: EngineId) {
  selectedNode.value = undefined;
  showOverview();
  if (id === selectedEngine.value || busy.value) return;
  sessions.set(selectedEngine.value, { queries: queries.value, activeId: activeId.value });
  selectedEngine.value = id;
  persistLocally.value = false;
  workspaceId.value = 'main';
  const session = sessions.get(id);
  queries.value = session?.queries ?? [createTab(1, defaultSource(id))];
  activeId.value = session?.activeId ?? 1;
  loadHistory();
  await initializeClient();
}

function selectNode(node: SchemaNode) {
  selectedNode.value = node;
  showOverview();
}

function showOverview() {
  activeView.value = 'overview';
  editor?.destroy();
  editor = undefined;
}

function clearResults() {
  for (const tab of queries.value) {
    tab.results = [];
    tab.index = 0;
    tab.error = '';
  }
}

async function activateQuery(id: number) {
  if (activeView.value === 'query' && activeId.value === id && editor) return;
  activeId.value = id;
  activeView.value = 'query';
  activeResultTab.value = 'result';
  await nextTick();
  createEditor(query.value.source);
}

async function newQuery(initial = '', exampleId?: string) {
  const id = queries.value.at(-1)!.id + 1;
  queries.value.push(createTab(id, initial, exampleId));
  await activateQuery(id);
}

function closeQuery(tab: QueryTab) {
  if (tab.source !== tab.initial && !window.confirm('关闭查询后，未保存的修改会丢失。确认关闭？')) return;
  const position = queries.value.indexOf(tab);
  if (tab.id === activeId.value) void activateQuery(queries.value[position ? position - 1 : 1].id);
  queries.value.splice(position, 1);
}

async function openQuery(source: string, exampleId?: string) {
  // Keep modified drafts when previewing another object or loading a lesson.
  if (query.value.source !== query.value.initial && query.value.source.trim()) return newQuery(source, exampleId);
  Object.assign(query.value, createTab(activeId.value, source, exampleId));
  activeResultTab.value = 'result';
  activeView.value = 'query';
  await nextTick();
  createEditor(source);
}

function chooseExample(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  const example = workbenchExample(selectedEngine.value, id);
  void openQuery(example?.sql ?? defaultSource(selectedEngine.value), example?.id);
}

function formatQuery() {
  if (!editor) return;
  editor.dispatch({ changes: sqlLineBreaks(query.value.source, selectedEngine.value === 'sqlite') });
  editor.focus();
}

async function insertObjectQuery(node: SchemaNode) {
  await openQuery(buildObjectPreviewSource(selectedEngine.value, node.name));
}

async function previewObject(node: SchemaNode) {
  await openQuery(buildObjectPreviewSource(selectedEngine.value, node.name, 100));
  await runQuery();
}

async function setPersistence(enabled: boolean) {
  persistLocally.value = enabled;
  await initializeClient();
}

async function setWorkspace(value: string) {
  workspaceId.value = value.trim() || 'main';
  await initializeClient();
}

async function runQuery(mode: 'selection' | 'statement' = 'selection') {
  if (!client || busy.value || !ready.value) return;
  const tab = query.value;
  const selection = editor?.state.selection.main;
  busy.value = true;
  tab.error = '';
  tab.results = [];
  activeResultTab.value = 'result';
  try {
    let source = tab.source;
    if (mode === 'statement') {
      if (!selection) throw new Error('请在编辑器中定位到要运行的语句。');
      source = selectedEngine.value === 'sqlite'
        ? await client.sqliteStatementAt(source, selection.head)
        : postgresStatementAt(source, selection.head);
    } else if (selection && !selection.empty) {
      source = source.slice(selection.from, selection.to);
    }
    if (!source.trim()) throw new Error('请将光标移到语句中，或选中要运行的代码。');
    tab.results = await client.execute(source, 1000);
    tab.index = Math.max(0, tab.results.length - 1);
    while (tab.index > 0 && !tab.results[tab.index].columns.length) tab.index--;
    addHistory(source);
    await refreshSchema(false);
  } catch (error) {
    tab.error = messageOf(error);
  } finally {
    busy.value = false;
  }
}

async function resetWorkspace() {
  if (!client || busy.value) return;
  busy.value = true;
  query.value.error = '';
  try {
    const status = await client.reset('lessons');
    applyStatus(status);
    clearResults();
    selectedNode.value = undefined;
    await refreshSchema(false);
  } catch (error) {
    runtimeWarning.value = `重置失败：${messageOf(error)}`;
  } finally {
    busy.value = false;
  }
}

async function refreshSchema(manageBusy = true) {
  if (!client) return;
  if (manageBusy) busy.value = true;
  explorerMessage.value = '';
  try {
    const nextSchema = await client.listSchema();
    schema.value = nextSchema;
    if (selectedNode.value) selectedNode.value = nextSchema.find((node) => node.name === selectedNode.value?.name && node.type === selectedNode.value?.type);
  } catch (error) {
    explorerMessage.value = `对象读取失败：${messageOf(error)}`;
  } finally {
    if (manageBusy) busy.value = false;
  }
}

async function importSelectedFile(file: File) {
  if (!client || busy.value) return;
  busy.value = true;
  try {
    await client.importFile?.(file);
    runtimeWarning.value = `${file.name} 已导入；请按当前引擎的文件函数进行查询。`;
    await refreshSchema(false);
  } catch (error) {
    query.value.error = messageOf(error);
    activeResultTab.value = 'result';
  } finally {
    busy.value = false;
  }
}

async function downloadDatabase() {
  if (!client || busy.value) return;
  busy.value = true;
  try {
    const blob = await client.exportDatabase?.();
    if (!blob) return;
    const extension = selectedEngine.value === 'indexeddb' ? '.json' : selectedEngine.value === 'pglite' ? '.tar.gz' : '.sqlite3';
    downloadBlob(blob, `hello-sql-${selectedEngine.value}-${workspaceId.value}${extension}`);
  } catch (error) {
    query.value.error = messageOf(error);
  } finally {
    busy.value = false;
  }
}

function downloadCsv(rows: ExecutionResult['rows']) {
  if (!activeResult.value) return;
  const headers = activeResult.value.columns.map((column) => csvCell(column.name)).join(',');
  const body = rows.map((row) => activeResult.value!.columns.map((column) => csvCell(row[column.name])).join(',')).join('\n');
  downloadBlob(new Blob([`${headers}\n${body}`], { type: 'text/csv;charset=utf-8' }), `hello-sql-${selectedEngine.value}-result.csv`);
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function restoreDefaultQuery() {
  const tab = query.value;
  tab.source = tab.initial || defaultSource(selectedEngine.value);
  createEditor(tab.source);
}
function addHistory(source: string) {
  history.value = [{ source, time: Date.now() }, ...history.value.filter((item) => item.source !== source)].slice(0, 20);
  try { localStorage.setItem(historyKey(), JSON.stringify(history.value)); }
  catch { runtimeWarning.value = '浏览器无法保存查询历史，本次执行结果仍可查看。'; }
}
function loadHistory() {
  history.value = loadList(historyKey());
  saved.value = loadList(savedKey());
}
function loadList(key: string) {
  try {
    const items = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(items) ? items.filter(item => typeof item?.source === 'string' && typeof item.time === 'number') : [];
  } catch { return []; }
}
function savedKey() { return `hello-sql:v1:saved:${selectedEngine.value}`; }
function toggleSaved() {
  const source = query.value.source;
  const updated = isSaved.value ? saved.value.filter(item => item.source !== source) : [{ source, time: Date.now() }, ...saved.value];
  try {
    localStorage.setItem(savedKey(), JSON.stringify(updated));
    saved.value = updated;
  } catch { runtimeWarning.value = '收藏失败，请检查浏览器的本地存储空间。'; }
}
async function restoreHistory(source: string) {
  activeResultTab.value = 'result';
  await openQuery(source);
}
function historyKey() { return `hello-sql:v1:history:${selectedEngine.value}`; }
function applyStatus(status: EngineStatus) {
  runtimeWarning.value = status.warning || '';
  persistLocally.value = status.persistence === 'browser';
}
function csvCell(value: unknown) { return `"${formatCell(value).replaceAll('"', '""')}"`; }
function formatCell(value: unknown) { return value === null ? 'NULL' : typeof value === 'object' ? JSON.stringify(value) : String(value); }
function messageOf(error: unknown) { return error instanceof Error ? error.message : String(error); }

watchEffect(() => {
  if (!sidebarBound.value) return;
  workbenchSidebarState.allowEngineSwitch = props.allowEngineSwitch;
  workbenchSidebarState.activeEngine = selectedEngine.value;
  workbenchSidebarState.schema = schema.value;
  workbenchSidebarState.selectedNode = selectedNode.value;
  workbenchSidebarState.ready = ready.value;
  workbenchSidebarState.busy = busy.value;
  workbenchSidebarState.message = explorerMessage.value;
});

watch(isDark, (dark) => {
  editor?.dispatch({ effects: editorTheme.reconfigure(createEditorTheme(dark)) });
});

watch(schema, () => {
  editor?.dispatch({ effects: language.reconfigure(queryLanguage()) });
});

watch(() => query.value.exampleId, (id) => {
  if (props.allowEngineSwitch) return;
  const url = new URL(window.location.href);
  if (url.searchParams.get('example') === (id ?? null)) return;
  if (id) url.searchParams.set('example', id);
  else url.searchParams.delete('example');
  window.history.replaceState(window.history.state, '', url);
});

onMounted(async () => {
  disconnectSidebar = connectWorkbenchSidebar({ selectEngine, selectNode, refresh: refreshSchema });
  sidebarBound.value = true;
  loadHistory();
  const example = workbenchExample(selectedEngine.value, new URLSearchParams(window.location.search).get('example'));
  if (example) await openQuery(example.sql, example.id);
  await initializeClient();
});
onBeforeUnmount(() => {
  sidebarBound.value = false;
  disconnectSidebar?.();
  editor?.destroy();
  void client?.close();
});
</script>

<style scoped>
.db-workbench { margin: 1.2rem 0 2.4rem; overflow: hidden; border: 1px solid var(--vp-c-divider); border-radius: 14px; background: var(--vp-c-bg); box-shadow: var(--sql-shadow-lg); }
.workbench-header { display: flex; min-height: 3.8rem; align-items: center; justify-content: space-between; gap: .8rem; padding: .65rem .85rem; border-bottom: 1px solid var(--vp-c-divider); background: linear-gradient(125deg, var(--sql-panel), var(--vp-c-bg)); }
.workbench-identity { display: flex; min-width: 0; align-items: center; gap: .65rem; }
.workbench-identity div { min-width: 0; }
.workbench-identity p { margin: 0; overflow: hidden; color: var(--vp-c-brand-1); font-size: .59rem; font-weight: 800; letter-spacing: .05em; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
.workbench-identity h3 { margin: .12rem 0 0; overflow: hidden; font-size: .92rem; text-overflow: ellipsis; white-space: nowrap; }
.runtime-status { display: inline-flex; flex: 0 0 auto; align-items: center; gap: .4rem; border: 1px solid var(--vp-c-divider); border-radius: 999px; padding: .32rem .5rem; background: var(--vp-c-bg); color: var(--vp-c-text-2); font-size: .66rem; font-weight: 750; }
.runtime-status i { width: .42rem; height: .42rem; border-radius: 50%; background: var(--sql-status-idle); }
.runtime-status.ready i { background: var(--sql-status-ready); box-shadow: 0 0 0 4px var(--sql-status-ring); }
.runtime-status.busy i { background: var(--sql-status-busy); animation: pulse 1s infinite; }
.runtime-status.failed { color: var(--doc-danger-text); }
.runtime-status.failed i { background: var(--doc-danger-text); }
.runtime-warning { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem; padding: .5rem .8rem; border-bottom: 1px solid var(--sql-warning-border); background: var(--sql-warning-bg); color: var(--sql-warning-text); font-size: .7rem; }
.runtime-warning span { flex: 1 1 240px; overflow-wrap: anywhere; }
.runtime-warning button { flex: 0 0 auto; background: var(--doc-action-bg); color: var(--doc-action-text); }
.runtime-warning button:hover:not(:disabled) { background: var(--doc-action-hover-bg); color: var(--doc-action-text); }
.runtime-warning button:active:not(:disabled) { background: var(--doc-action-active-bg); }
.manager-shell { min-height: 650px; }
.workbench-center { min-width: 0; }
.main-tabs { display: flex; min-height: 3rem; align-items: end; gap: .15rem; padding: 0 .7rem; overflow-x: auto; white-space: nowrap; border-bottom: 1px solid var(--vp-c-divider); background: var(--sql-panel); }
.query-tab { display: flex; align-items: center; }
.query-tab .close-tab { min-height: 0; padding: .1rem .25rem; }
.main-tabs > span { flex: 1; }
.main-tabs small { align-self: center; color: var(--vp-c-text-3); font: .62rem/1 ui-monospace, monospace; }
button { border: 1px solid var(--vp-c-divider); border-radius: .42rem; padding: .36rem .58rem; background: var(--vp-c-bg); color: var(--vp-c-text-2); cursor: pointer; font-size: .7rem; font-weight: 700; }
button:hover:not(:disabled) { border-color: var(--vp-c-brand-2); color: var(--vp-c-brand-1); }
button:disabled { cursor: wait; opacity: .55; }
.main-tabs button { min-height: 2.45rem; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: transparent; }
.main-tabs button.active { border-bottom-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
.workbench-upper { height: 390px; min-height: 390px; overflow: hidden; }
.workbench-upper :deep(.overview-pane) { box-sizing: border-box; height: 100%; min-height: 0; }
.query-pane { display: grid; height: 100%; min-width: 0; grid-template-rows: auto minmax(0, 1fr); }
.pane-toolbar { display: flex; flex-wrap: wrap; min-height: 3rem; align-items: center; justify-content: space-between; gap: .45rem; padding: .45rem .7rem; border-bottom: 1px solid var(--vp-c-divider); background: var(--sql-editor-toolbar); color: var(--sql-editor-text); }
.pane-toolbar > div:first-child { display: grid; gap: .08rem; }
.pane-toolbar span { font-size: .72rem; font-weight: 800; }
.pane-toolbar small { color: var(--vp-c-text-2); font-size: .68rem; }
.pane-toolbar select { max-width: 100%; padding: .1rem .35rem; border: 1px solid var(--sql-line); border-radius: .35rem; background: var(--sql-editor-toolbar-button); font-size: .8rem; font-weight: 650; cursor: pointer; appearance: auto; }
.toolbar-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem; }
.toolbar-actions a { margin: 0 .2rem; font-size: .74rem; }
.toolbar-actions button { border-color: var(--sql-line); background: var(--sql-editor-toolbar-button); color: var(--sql-editor-text); }
.toolbar-actions button[aria-pressed="true"] { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); }
.run-button { border-color: var(--doc-action-bg) !important; background: var(--doc-action-bg) !important; color: var(--sql-on-accent) !important; }
.run-button:hover:not(:disabled) { background: var(--doc-action-hover-bg) !important; }
.run-button:active:not(:disabled) { background: var(--doc-action-active-bg) !important; }
.query-editor { height: 100%; min-height: 0; overflow: hidden; }
@keyframes pulse { 50% { opacity: .35; } }
@media (max-width: 840px) {
  .manager-shell { min-height: 0; }
  .workbench-upper { height: 390px; min-height: 390px; }
  .main-tabs small { display: none; }
}
@media (max-width: 520px) {
  .workbench-header { flex-wrap: wrap; }
  .workbench-identity { order: -1; width: calc(100% - 7rem); }
  .runtime-status { margin-left: auto; }
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { withBase } from 'vitepress';
import { alternatives, exercises, levels, type Exercise } from '../data/exercises';
import { shopTables } from '../data/ecommerce';
import type { Answer, Attempt, ShopSnapshot } from '../runtime/exerciseJudge';
import SqlExerciseTable from './SqlExerciseTable.vue';

type RecordItem = { passed?: boolean; favorite?: boolean };
type Mode = 'preview' | 'run' | 'submit';
const prefix = 'hello-sql:shop:v1:';
const progress = ref<Record<string, RecordItem>>({});
const drafts = ref<Record<string, string>>({});
const task = ref(exercises[0]);
const current = computed(() => progress.value[task.value.id] || {});
const alternative = computed(() => alternatives[task.value.id]);
const related = computed(() => shopTables.filter(table => new RegExp(`\\b${table.name}\\b`).test(task.value.sql)));
const level = ref('');
const status = ref('');
const keyword = ref('');
const storageUnavailable = ref(false);
const attempt = ref<Attempt>();
const expected = ref<Answer>();
const snapshots = ref<ShopSnapshot[]>([]);
const previewTable = ref('');
const previewVariant = ref(0);
const busy = ref<Mode>();
const error = ref('');
const submitted = ref('');
const source = computed({
  get: () => drafts.value[task.value.id] ?? '',
  set: (value: string) => { drafts.value[task.value.id] = value; },
});
const done = computed(() => exercises.filter(item => progress.value[item.id]?.passed).length);
const stages = computed(() => levels.map(name => {
  const tasks = exercises.filter(item => item.level === name);
  return { name, total: tasks.length, passed: tasks.filter(item => progress.value[item.id]?.passed).length };
}));
const filtered = computed(() => exercises.filter(item => {
  const state = progress.value[item.id];
  if (level.value && item.level !== level.value) return false;
  if (status.value === 'favorite' && !state?.favorite) return false;
  if (status.value === 'wrong' && state?.passed !== false) return false;
  if (status.value === 'done' && !state?.passed) return false;
  if (status.value === 'todo' && state?.passed) return false;
  const text = [item.title, item.prompt, item.topic, item.id].join(' ').toLowerCase();
  return text.includes(keyword.value.trim().toLowerCase());
}));
const position = computed(() => filtered.value.findIndex(item => item.id === task.value.id));
const dirty = computed(() => Boolean(attempt.value?.actual || error.value) && submitted.value !== source.value);
const numberOf = (item: Exercise) => String(exercises.findIndex(entry => entry.id === item.id) + 1).padStart(2, '0');
let worker: Worker | undefined;
let timeout: number | undefined;

function save(key: string, value: string) {
  try { localStorage.setItem(prefix + key, value); } catch { storageUnavailable.value = true; }
}
function update(newValues: RecordItem) {
  progress.value[task.value.id] = { ...current.value, ...newValues };
  save(task.value.id, JSON.stringify(current.value));
}
function dispose() {
  window.clearTimeout(timeout);
  worker?.terminate();
  worker = undefined;
  busy.value = undefined;
}
function run(mode: Mode) {
  if (busy.value || (mode !== 'preview' && !source.value.trim())) return;
  error.value = '';
  attempt.value = expected.value ? { expected: expected.value } : undefined;
  busy.value = mode;
  submitted.value = source.value;
  try {
    worker ??= new Worker(new URL('../runtime/workers/exercise.worker.ts', import.meta.url), { type: 'module' });
    const active = worker;
    worker.onmessage = ({ data }: MessageEvent<{ error?: string; attempt?: Attempt; snapshots?: ShopSnapshot[] }>) => {
      if (active !== worker) return;
      window.clearTimeout(timeout);
      busy.value = undefined;
      if (data.snapshots) snapshots.value = data.snapshots;
      if (data.error) {
        const scope = task.value.writeTable ? '只允许修改 ' + task.value.writeTable + ' 表。' : '这是只读练习，请使用查询语句。';
        error.value = /not authorized/i.test(data.error) ? scope : data.error;
        if (mode === 'submit') update({ passed: false });
        return;
      }
      attempt.value = data.attempt;
      if (!data.attempt?.variant) expected.value = data.attempt?.expected;
      if (mode === 'submit' && data.attempt?.passed !== undefined) update({ passed: data.attempt.passed });
    };
    worker.onerror = () => {
      if (active !== worker) return;
      dispose();
      error.value = '练习环境加载失败，请重新运行。';
    };
    timeout = window.setTimeout(() => {
      dispose();
      error.value = '运行超过 10 秒，已关闭本次临时库。请检查连接条件或递归终止条件。';
    }, 10000);
    worker.postMessage({
      id: task.value.id, source: mode === 'preview' ? undefined : submitted.value,
      submit: mode === 'submit', previewData: !snapshots.value.length,
    });
  } catch (problem) {
    dispose();
    error.value = String(problem);
  }
}
function openTask(item: Exercise) {
  if (busy.value) dispose();
  task.value = item;
  expected.value = undefined;
  previewTable.value = related.value[0]?.name ?? 'orders';
  previewVariant.value = 0;
  const url = new URL(location.href);
  url.searchParams.set('id', item.id);
  history.replaceState(history.state, '', url);
  save('recent', item.id);
  run('preview');
}
function selectTask(event: Event) {
  const item = exercises.find(item => item.id === (event.target as HTMLSelectElement).value);
  if (item) openTask(item);
}
function clearFilters() {
  status.value = level.value = keyword.value = '';
}

onMounted(() => {
  let requested = new URL(location.href).searchParams.get('id');
  try {
    requested ||= localStorage.getItem(prefix + 'recent');
    for (const item of exercises) {
      const value = localStorage.getItem(prefix + item.id);
      if (!value) continue;
      try {
        const stored = JSON.parse(value);
        progress.value[item.id] = {
          passed: typeof stored?.passed === 'boolean' ? stored.passed : undefined,
          favorite: stored?.favorite === true,
        };
      } catch { /* A malformed entry must not hide the rest of the progress. */ }
    }
  } catch { storageUnavailable.value = true; }
  openTask(exercises.find(item => item.id === requested) || exercises[0]);
});
onBeforeUnmount(dispose);
</script>

<template>
  <section class="exercise" aria-label="电商 SQL 练习">
    <div class="bar">
      <span>电商订单 · SQLite</span>
      <span class="spacer" />
      <progress :value="done" :max="exercises.length" aria-label="通过题数" />
      <strong>通过 {{ done }} / {{ exercises.length }}</strong>
    </div>
    <div class="filters">
      <input v-model="keyword" type="search" placeholder="搜索题目或知识点" aria-label="搜索题目或知识点">
      <select v-model="level" aria-label="难度">
        <option value="">全部难度</option>
        <option v-for="item in stages" :key="item.name" :value="item.name">{{ item.name }} {{ item.passed }}/{{ item.total }}</option>
      </select>
      <select v-model="status" aria-label="练习状态">
        <option value="">全部状态</option>
        <option value="todo">未通过</option>
        <option value="done">已通过</option>
        <option value="wrong">错题集</option>
        <option value="favorite">我的收藏</option>
      </select>
      <select :value="position >= 0 ? task.id : ''" :disabled="!filtered.length" aria-label="选择练习题" @change="selectTask">
        <option v-if="position < 0" disabled value="">{{ filtered.length ? '从筛选结果中选择' : '暂无匹配题目' }}</option>
        <option v-for="item in filtered" :key="item.id" :value="item.id">
          {{ numberOf(item) }} · {{ item.title }}{{ progress[item.id]?.passed ? ' ✓' : '' }}
        </option>
      </select>
    </div>
    <div v-if="level || status || keyword" class="bar">
      <span>筛出 {{ filtered.length }} 题{{ position < 0 ? '，当前题目保留在下方' : '' }}</span>
      <button v-if="position < 0 && filtered.length" @click="openTask(filtered[0])">打开首个匹配题目</button>
      <button @click="clearFilters">清除筛选</button>
    </div>
    <div v-if="storageUnavailable" role="status">浏览器本地存储不可用，进度仅在当前页面有效。</div>
    <article :key="task.id">
      <div class="bar">
        <span class="label">{{ task.level }}</span>
        <span>{{ task.topic }} · {{ task.writeTable ? '核对整表' : task.ordered ? '按序比较' : '行序不限' }}</span>
        <strong v-if="current.passed" class="pass">已通过</strong>
        <span class="spacer" />
        <button :aria-pressed="Boolean(current.favorite)" @click="update({ favorite: !current.favorite })">
          {{ current.favorite ? '★ 已收藏' : '☆ 收藏' }}
        </button>
      </div>
      <h2>{{ numberOf(task) }} · {{ task.title }}</h2>
      <p>{{ task.prompt }}</p>
      <div class="note">金额单位为分，已付款订单满足 <code>status = 'paid'</code>。<a :href="withBase('/reference/datasets/')">数据字典</a></div>
      <div v-for="table in related" :key="table.name" class="schema">
        <strong>{{ table.name }}</strong><span>{{ table.label }}</span><code>{{ table.fields }}</code>
      </div>
      <details>
        <summary>查看各表原始数据</summary>
        <div class="bar">
          <select v-model="previewTable" aria-label="查看数据表">
            <option v-for="table in shopTables" :key="table.name" :value="table.name">{{ table.name }} · {{ table.label }}</option>
          </select>
          <select v-model="previewVariant" aria-label="选择数据版本">
            <option :value="0">样例数据</option>
            <option :value="1">扩展数据</option>
          </select>
        </div>
        <SqlExerciseTable v-if="snapshots[previewVariant]?.[previewTable]" :title="previewTable"
          :answer="snapshots[previewVariant][previewTable]" />
      </details>
      <div class="workspace">
        <div class="editor">
          <div class="bar">
            <label for="exercise-sql">{{ task.writeTable ? '写入 · ' + task.writeTable : '查询练习' }}</label>
            <span class="spacer" />
            <button :disabled="!!busy || !source.trim()" @click="run('run')">运行</button>
            <button class="primary" :disabled="!!busy || !source.trim()" @click="run('submit')">提交判题</button>
          </div>
          <textarea id="exercise-sql" v-model="source" spellcheck="false" :readonly="!!busy && busy !== 'preview'"
            aria-keyshortcuts="Control+Enter Meta+Enter"
            placeholder="在这里写一条 SQL…   Ctrl / ⌘ + Enter 运行" rows="7" autocapitalize="off" autocomplete="off"
            @keydown.ctrl.enter.prevent="run('run')" @keydown.meta.enter.prevent="run('run')" />
        </div>
        <SqlExerciseTable v-if="attempt" :title="attempt.variant ? '扩展数据预期' : '预期结果'" :answer="attempt.expected" />
      </div>
      <div role="status" aria-live="polite">
        <div v-if="busy" class="notice">{{ busy === 'preview' ? '正在准备样例…' : '正在临时库中运行…' }}</div>
        <div v-else-if="error" class="notice fail">{{ error }}</div>
        <div v-else-if="attempt?.message" :class="['notice', attempt.passed ? 'pass' : 'fail']">{{ attempt.message }}</div>
        <div v-if="dirty" class="note">SQL 已修改，请重新运行查看最新结果。</div>
      </div>
      <SqlExerciseTable v-if="attempt?.actual" :title="attempt.variant ? '扩展数据实际结果' : '运行结果'" :answer="attempt.actual" />
      <details><summary>查看提示</summary>{{ task.hint }}</details>
      <details>
        <summary>参考答案</summary>
        <pre><code>{{ task.sql }}</code></pre>
        <button :disabled="!!busy" @click="source = task.sql">用参考答案替换编辑内容</button>
      </details>
      <details v-if="alternative">
        <summary>另一种解法</summary>
        <p>{{ alternative.note }}</p>
        <pre><code>{{ alternative.sql }}</code></pre>
        <button :disabled="!!busy" @click="source = alternative.sql">用另一种解法替换编辑内容</button>
      </details>
    </article>
    <div class="bar">
      <button :disabled="position < 1" @click="openTask(filtered[position - 1])">上一题</button>
      <span class="spacer" />
      <small v-if="position >= 0">{{ position + 1 }} / {{ filtered.length }}</small>
      <button :disabled="position < 0 || position + 1 >= filtered.length" @click="openTask(filtered[position + 1])">下一题</button>
    </div>
  </section>
</template>

<style scoped>
:global(.exercise-page .VPDoc .container),
:global(.exercise-page .VPDoc .content),
:global(.VPDoc.exercise-page .container),
:global(.VPDoc.exercise-page .content) { max-width: 1120px !important; }
:global(.exercise-page .VPDoc .content-container),
:global(.VPDoc.exercise-page .content-container) { max-width: 1056px !important; }
.exercise { margin: 16px 0 28px; color: var(--sql-ink); }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--sql-muted); font-size: 14px; }
.spacer { flex: 1; }
progress { accent-color: var(--vp-c-brand-1); width: min(95px, 25vw); height: 9px; }
.filters { display: grid; gap: 8px; grid-template-columns: 1.1fr 140px 110px 1.35fr; margin: 12px 0 4px; }
input, select, button { font: inherit; color: var(--sql-ink); background: var(--vp-c-bg); border: 1px solid var(--sql-line); border-radius: 8px; min-width: 0; padding: 6px 11px; font-size: 14px; line-height: 24px; }
select { appearance: auto; }
button:not(:disabled):hover, button[aria-pressed=true] { color: var(--vp-c-brand-1); border-color: currentColor; }
button.primary { color: white; background: var(--doc-action-bg); border-color: transparent; }
button.primary:not(:disabled):hover { color: white; background: var(--doc-action-hover-bg); }
button:disabled { opacity: .5; cursor: not-allowed; }
article { margin: 16px 0; padding: clamp(14px, 3vw, 24px); border-radius: 14px; border: 1px solid var(--sql-line); }
.label, .notice { font-size: 13px; padding: 1px 9px; border-radius: 6px; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); font-weight: 600; }
.notice { margin: 15px 0; padding: 7px 12px; overflow-wrap: anywhere; }
.fail { color: var(--sql-danger); background: var(--sql-danger-bg); }
.pass { color: var(--doc-success-text); }
h2 { margin: 10px 0 0; padding: 0; border: 0; font-size: 22px; }
p { margin: 8px 0; }
.note { font-size: 14px; color: var(--sql-muted); }
details { font-size: 14px; padding-top: 8px; margin-top: 12px; border-top: 1px solid var(--sql-line); }
summary { cursor: pointer; color: var(--vp-c-brand-1); font-weight: 600; }
details .bar { margin-block: 8px; }
.schema { display: grid; align-items: baseline; grid-template-columns: 112px 70px minmax(0, 1fr); gap: 4px; font-size: 13px; }
.schema span, .editor label { color: var(--sql-muted); font-size: 13px; }
.schema strong { font: 600 13px var(--vp-font-family-mono); }
.schema code { background: none; padding: 0; color: var(--sql-ink); }
.workspace { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-top: 16px; }
.editor label { font-weight: 600; }
textarea, pre { display: block; width: 100%; margin: 4px 0 10px; padding: 12px; line-height: 1.6; border: 1px solid var(--sql-line); color: var(--sql-editor-text); background: var(--sql-editor-bg); border-radius: 9px; resize: vertical; font: 14px/1.65 var(--vp-font-family-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
pre code { color: inherit; }
@media (max-width: 770px) {
  .filters, .workspace { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filters input, .filters select:last-child, .workspace > * { grid-column: 1 / -1; }
  .schema { grid-template-columns: 112px 1fr; }
  .schema code { grid-column: 1 / -1; line-height: 18px; }
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { withBase } from 'vitepress';
import { handbookEntries } from '../data/databaseNavigation';
import { lessons, queryExample } from '../data/lessonExamples';
import { engineCatalog } from '../data/engineCatalog';
import type { EngineWorkerClient } from '../runtime/EngineWorkerClient';
import type { ExecutionResult } from '../runtime/types';
import DatabaseLogo from './DatabaseLogo.vue';

const paths = [
  { title: '系统学 SQL', lead: '从查询、分组到事务与优化，按顺序学完 ' + lessons.length + ' 课。', href: '/reference/learn/', icon: 'M3 5h6l3 2 3-2h6v14h-6l-3 2-3-2H3zM12 7v14' },
  { title: '电商实战', lead: '用订单、支付和退款记录，算出每月的销售额。', href: '/reference/projects/', icon: 'M3 19h18M6 15v-5m6 5V4m6 11V8' },
  { title: '数据库原理', lead: '用可操作的示意图观察连接、索引与并发。', href: '/reference/internals/', icon: 'M9 3h6v5H9zM2 16h7v5H2zm13 0h7v5h-7zM12 8v4m-7 4v-4h14v4' },
  { title: '查询案例库', lead: '按产品和主题查找实测语句、结果与执行计划。', href: '/reference/examples/', icon: 'M4 3h16v18H4zM4 9h16M4 15h16M10 9v12' },
  { title: '跨库对照', lead: '比较同一查询在 SQLite、DuckDB 和 PostgreSQL 中的表现。', href: '/matrix/compare', icon: 'M3 7h17l-4-4m5 14H4l4 4M3 7l4 4m14 6-4-4' },
  { title: '数据库选型', lead: '从部署方式与业务需求出发，列出候选产品和验证要点。', href: '/reference/selection/', icon: 'M4 4h16l-6 8v6l-4 2v-8z' },
];
const featuredLessons = ['select-basic', 'join-left', 'window-rank', 'schema', 'transaction-rollback', 'indexes']
  .map(id => lessons.find(lesson => lesson.id === id)!);
const sql = ref(queryExample);
const busy = ref(false);
const error = ref('');
const result = ref<ExecutionResult>();
let client: EngineWorkerClient | undefined;
let unmounted = false;
onBeforeUnmount(() => { unmounted = true; client?.dispose(); });
const lines = computed(() => sql.value.split('\n').length);

async function run() {
  if (busy.value || !sql.value.trim()) return;
  busy.value = true;
  error.value = '';
  result.value = undefined;
  try {
    const { EngineWorkerClient } = await import('../runtime/EngineWorkerClient');
    if (unmounted) return;
    client = new EngineWorkerClient('sqlite');
    await client.init({ persistence: 'memory', workspaceId: 'home' });
    const results = await client.execute(sql.value, 10);
    result.value = results.at(-1);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    client?.dispose();
    client = undefined;
    busy.value = false;
  }
}

function reset() {
  sql.value = queryExample;
  error.value = '';
  result.value = undefined;
}
</script>

<template>
  <div class="sql-start">
    <section class="opening">
      <div>
        <p class="kicker"><span></span> HELLO SQL</p>
        <h1>写下第一条 <em>SQL</em></h1>
        <p class="intro">在浏览器里查数据、做统计、读懂执行计划。学完一节课，再用电商订单练习。</p>
        <div class="actions">
          <a class="primary" :href="withBase('/reference/learn/')">开始学习 SQL <span aria-hidden="true">→</span></a>
          <a :href="withBase('/reference/exercises/')">在线练习 · 100 题</a>
        </div>
        <div class="shortcuts">
          <a :href="withBase('/playground/')">🧪 实验台</a>
          <a :href="withBase('/products/')">数据库手册 · {{ handbookEntries.length }} 篇</a>
          <a :href="withBase('/matrix/')">⚖️ 对比矩阵</a>
        </div>
      </div>
      <div class="console">
        <header><span><DatabaseLogo id="sqlite" :size="24" /> SQLite</span><small>临时数据库 · 每次运行重新开始</small></header>
        <div class="editor">
          <span aria-hidden="true">{{ Array.from({ length: Math.max(5, lines) }, (_, i) => i + 1).join('\n') }}</span>
          <textarea v-model="sql" aria-label="试写 SQL" :rows="Math.max(5, lines)" :disabled="busy" spellcheck="false" wrap="off"
            @input="error = ''; result = undefined" @keydown.ctrl.enter.prevent="run" @keydown.meta.enter.prevent="run" />
        </div>
        <div class="toolbar">
          <button type="button" :disabled="busy || !sql.trim()" @click="run">{{ busy ? '运行中…' : '▶ 运行 SQL' }}</button>
          <button type="button" :disabled="busy" @click="reset">恢复示例</button>
        </div>
        <div class="output" aria-live="polite">
          <p v-if="error" class="err">{{ error }}</p>
          <template v-else-if="result">
            <p>{{ result.truncated ? '仅显示前 10 行' : result.message || '执行完成' }} · {{ result.elapsedMs.toFixed(1) }} ms</p>
            <div v-if="result.columns.length" class="scroll">
              <table>
                <thead><tr><th v-for="col in result.columns" :key="col.name">{{ col.name }}</th></tr></thead>
                <tbody><tr v-for="(row, i) in result.rows" :key="i"><td v-for="col in result.columns" :key="col.name">{{ row[col.name] ?? 'NULL' }}</td></tr></tbody>
              </table>
            </div>
          </template>
          <p v-else>{{ busy ? '正在本地准备示例和查询结果…' : '试一试，先运行查询，再把 90 改为 95。结果少了几行？' }}</p>
        </div>
      </div>
    </section>
    <section class="block">
      <h2>选择下一步</h2>
      <div class="paths">
        <a v-for="path in paths" :key="path.href" :href="withBase(path.href)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path :d="path.icon" /></svg>
          <h3>{{ path.title }} <span aria-hidden="true">↗</span></h3>
          <p>{{ path.lead }}</p>
        </a>
      </div>
    </section>
    <section class="block">
      <h2>SQL 基础 <a :href="withBase('/reference/learn/')">全部 {{ lessons.length }} 课 →</a></h2>
      <div class="lessons">
        <div v-for="item in featuredLessons" :key="item.id">
          <a :href="withBase('/reference/learn/' + item.id)">{{ item.title }}</a>
          <a :href="withBase('/playground/sqlite?example=' + item.id)">载入示例 →</a>
        </div>
      </div>
    </section>
    <section class="block">
      <h2>浏览器实验 <a :href="withBase('/playground/')">🧪 实验台 →</a></h2>
      <div class="engines">
        <a v-for="engine in engineCatalog" :key="engine.id" :href="withBase('/playground/' + engine.id)">
          <DatabaseLogo :id="engine.brandId" :size="30" /> {{ engine.label }}
        </a>
      </div>
      <p>从 <a :href="withBase('/reference/#小实验速查')">小实验速查</a> 载入 CSV 汇总、JSONB 筛选、记录关联或作者索引示例。IndexedDB 使用浏览器原生 API，其他四种环境使用 WebAssembly。查看 <a :href="withBase('/matrix/browser-wasm')">存储与运行限制</a>。</p>
    </section>
    <section class="block">
      <h2>数据库手册 <a :href="withBase('/products/')">筛选全部 {{ handbookEntries.length }} 篇 →</a></h2>
      <div class="shortcuts topics">
        <a :href="withBase('/matrix/architecture')">分析与分布式 SQL →</a>
        <a :href="withBase('/matrix/vector')">向量检索 →</a>
        <a :href="withBase('/reference/selection/?use=java')">Java 嵌入式选型 →</a>
        <a :href="withBase('/products/?mode=manual')">手册示例 →</a>
      </div>
      <div class="products">
        <a v-for="db in handbookEntries" :key="db.id" :href="withBase(db.href)"><DatabaseLogo :id="db.id" :size="26" /> {{ db.name }}</a>
      </div>
      <p>对照 <a :href="withBase('/matrix/transactions')">事务、并发与行级锁</a>、<a :href="withBase('/matrix/indexes-json')">索引与 JSON</a> 和 <a :href="withBase('/matrix/scaling')">复制与分片</a>，按工作负载选择引擎。</p>
    </section>
  </div>
</template>

<style scoped>
.sql-start { max-width: 1232px; margin: auto; padding: 0 48px 60px; color: var(--vp-c-text-1); }
.sql-start a:hover, .lessons a:hover { color: var(--vp-c-brand-1); }
.opening { display: grid; grid-template-columns: 1fr 1.06fr; align-items: start; gap: 6%; padding: clamp(52px, 6.2vw, 90px) 0 16px; }
.opening > *, .paths > *, .editor { min-width: 0; }
.kicker, header span, .engines a, .products a, .toolbar { display: flex; align-items: center; gap: 10px; }
.kicker { color: var(--vp-c-brand-1); font: 700 14px/24px var(--vp-font-family-mono); letter-spacing: .16em; margin: 8px 0 18px; }
.kicker span { width: 35px; height: 3px; background: currentColor; }
h1 { font-size: clamp(37px, 4.55vw, 60px); letter-spacing: -.05em; line-height: 1.22; font-weight: 800; }
em { font-style: normal; color: var(--vp-c-brand-1); }
.intro { max-width: 26em; margin: 21px 0 29px; font-size: clamp(16px, 1.6vw, 19px); line-height: 1.8; color: var(--vp-c-text-2); }
.actions, .shortcuts, .engines { display: flex; flex-wrap: wrap; gap: 12px; }
.actions a, button { display: inline-flex; gap: 10px; align-items: center; border-radius: 8px; padding: 12px 21px; font-size: 15px; line-height: 22px; font-weight: 600; background: var(--vp-c-bg-soft); }
.actions .primary { background: var(--doc-action-bg); color: #fff; }
.actions .primary:hover { background: var(--doc-action-hover-bg); color: #fff; }
.shortcuts { margin-top: 20px; column-gap: 22px; font-size: 14px; color: var(--vp-c-text-2); }
.topics { color: var(--vp-c-brand-1); margin: 0 0 22px; }
.console { overflow: hidden; border: 1px solid var(--sql-line); border-radius: 16px; box-shadow: 0 14px 38px #09334414; background: #112737; color: #edf9fa; }
header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; border-bottom: 1px solid #ffffff20; padding: 13px 20px; font-size: 14px; font-weight: 650; }
small { color: #abbdc9; font-size: 12px; font-weight: 400; }
.editor { display: flex; padding: 16px 0; max-height: 246px; overflow: auto; }
.editor span, textarea { font: 14px/1.9 var(--vp-font-family-mono); white-space: pre; }
.editor span { padding: 0 16px 0 20px; color: #829dad; user-select: none; text-align: right; }
textarea { resize: none; outline-offset: -2px; width: 100%; min-width: 0; padding: 0 12px 0 0; color: #c6f9e6; background: transparent; overflow-y: hidden; }
.toolbar { padding: 0 18px 17px; }
button { padding: 7px 13px; font-size: 13px; background: transparent; color: #cbdae2; }
button:first-child { background: #6ae0c6; color: #0c3637; }
button:hover { background: #224157; }
button:first-child:hover { background: #98efdb; }
button:disabled { opacity: .6; }
.output { background: var(--vp-c-bg-soft); padding: 14px 20px; font-size: 13px; color: var(--vp-c-text-2); }
.output .err { color: var(--sql-danger); overflow-wrap: anywhere; }
.scroll { overflow: auto; max-height: 222px; margin-top: 10px; }
table { width: 100%; text-align: left; border-collapse: collapse; white-space: nowrap; }
th, td { border-top: 1px solid var(--sql-line); padding: 5px 10px; color: var(--vp-c-text-1); }
.block { margin-top: 45px; }
h2, h3 { display: flex; align-items: center; justify-content: space-between; font-weight: 700; }
h2 { font-size: 23px; line-height: 34px; margin-bottom: 19px; }
h2 a, .lessons a + a, .block > p a { color: var(--vp-c-brand-1); font-size: 14px; font-weight: 550; }
.paths, .lessons, .products { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.paths > a { border: 1px solid var(--sql-line); border-radius: 12px; padding: 22px; }
.paths > a:hover, .engines a:hover { border-color: var(--vp-c-brand-1); background: var(--sql-panel); }
svg { width: 25px; height: 25px; color: var(--vp-c-brand-1); }
h3 { font-size: 18px; margin: 15px 0 7px; }
h3 span { color: var(--vp-c-text-3); }
.paths p, .block > p { font-size: 14px; line-height: 1.8; color: var(--vp-c-text-2); }
.block > p { margin-top: 18px; }
.lessons { grid-template-columns: repeat(2, 1fr); gap: 0 36px; }
.lessons > div { padding: 15px 0; border-bottom: 1px solid var(--sql-line); display: flex; justify-content: space-between; }
.engines a { padding: 9px 14px; border-radius: 8px; border: 1px solid var(--sql-line); font-weight: 550; font-size: 14px; }
.products { grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 16px; font-size: 14px; }
@media (max-width: 840px) {
  .opening { grid-template-columns: 1fr; gap: 32px; padding-top: 35px; }
  .intro { max-width: 36em; }
  .paths { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lessons { grid-template-columns: 1fr; }
  .sql-start { padding-inline: 24px; }
}
@media (max-width: 550px) {
  .paths { grid-template-columns: 1fr; gap: 10px; }
  .products { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .products a { overflow-wrap: anywhere; gap: 6px; font-size: 13px; }
  .paths > a { padding: 18px; }
  .editor span { padding-inline: 10px; }
  textarea { font-size: 13px; }
  .shortcuts { gap: 15px; }
  .sql-start { padding-inline: 18px; }
}
</style>

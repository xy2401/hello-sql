<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { withBase } from 'vitepress';
import { EngineWorkerClient } from '../.vitepress/theme/runtime/EngineWorkerClient';
import { engineCatalog } from '../.vitepress/theme/data/engineCatalog';
import type { ExecutionResult } from '../.vitepress/theme/runtime/types';
import DatabaseLogo from '../.vitepress/theme/components/DatabaseLogo.vue';

const engines = ['sqlite', 'duckdb', 'pglite'] as const;
type Engine = typeof engines[number];
const rank = `WITH ranked AS (
  SELECT title, category, score,
    ROW_NUMBER() OVER (
      PARTITION BY category
      ORDER BY score DESC, id
    ) AS pos
  FROM lessons
)
SELECT title, score FROM ranked
WHERE category = 'SQL 基础'
  AND pos <= 2
ORDER BY pos;`;
const ordering = `WITH sample(n) AS (
  VALUES (2), (NULL), (1)
)
SELECT n FROM sample
ORDER BY n ASC`;
const top = `SELECT title, score
FROM lessons
WHERE category = 'SQL 基础'
ORDER BY score DESC, id;`;
const tasks = [
  { name: '默认排序', note: '先找 NULL 在第一行还是最后一行。不同引擎的默认顺序可以不同，再切换到「指定空值位置」比较。', sql: () => ordering + ';' },
  { name: '指定空值位置', note: '同一组输入加上 NULLS LAST。结果应按 1、2、NULL 排列。', sql: () => ordering + ' NULLS LAST;' },
  { name: '报名统计', note: 'SQLite 用 1 表示已发布，另外两个库使用布尔值。只对已发布课程统计，LEFT JOIN 保留零报名的行。', sql: (engine: Engine) =>
    `SELECT c.id, COUNT(e.user_id) AS n
FROM courses AS c
LEFT JOIN enrollments AS e
  ON e.course_id = c.id
WHERE c.published = ${engine === 'sqlite' ? '1' : 'TRUE'}
GROUP BY c.id ORDER BY c.id;` },
  { name: '分组前两名', note: '按分类排名后只取 SQL 基础前两名。三个实验库的章节数据一致，应该都得到 94 和 89 两个分数。', sql: () => rank },
  { name: '执行计划', note: '三份计划都要寻找筛选和排序的步骤。只有 10 条章节数据，优化器也可能选择直接扫描。', sql: (engine: Engine) => (engine === 'sqlite' ? 'EXPLAIN QUERY PLAN' : 'EXPLAIN') + '\n' + top },
];
const task = ref(tasks[0]);
const outputs = ref<Partial<Record<Engine, ExecutionResult>>>({});
const errors = ref<Partial<Record<Engine, string>>>({});
const running = ref<Engine>();
let worker: EngineWorkerClient | undefined;

function choose(next: typeof tasks[number]) {
  if (running.value || task.value.name === next.name) return;
  task.value = next;
  outputs.value = {};
  errors.value = {};
}

async function run(engine: Engine) {
  if (running.value) return;
  running.value = engine;
  delete outputs.value[engine];
  delete errors.value[engine];
  try {
    worker = new EngineWorkerClient(engine);
    await worker.init({ persistence: 'memory', workspaceId: 'compare' });
    const [result] = await worker.execute(task.value.sql(engine), 50);
    outputs.value[engine] = result;
  } catch (cause) {
    errors.value[engine] = cause instanceof Error ? cause.message : String(cause);
  } finally {
    worker?.dispose();
    running.value = undefined;
  }
}
onBeforeUnmount(() => worker?.dispose());
</script>

<template>
  <div class="topics">
    <button v-for="item in tasks" :key="item.name" :aria-pressed="item.name === task.name"
      :disabled="!!running" @click="choose(item)">{{ item.name }}</button>
  </div>
  <p>{{ task.note }}</p>
  <div class="columns">
    <article v-for="id in engines" :key="id">
      <a :href="withBase('/playground/' + id)"><DatabaseLogo :id="engineCatalog[id].brandId" />{{ engineCatalog[id].label }}</a>
      <pre><code>{{ task.sql(id) }}</code></pre>
      <button :disabled="!!running" @click="run(id)">{{ running === id ? '本地运行中…' : '运行 ' + engineCatalog[id].label }}</button>
      <div aria-live="polite" class="output">
        <p v-if="errors[id]" role="alert">{{ errors[id] }}</p>
        <template v-else-if="outputs[id]">
          <small>本地实测 · {{ outputs[id]!.rows.length }} 行</small>
          <table>
            <thead><tr><th v-for="col in outputs[id]!.columns" :key="col.name">{{ col.name }}</th></tr></thead>
            <tbody><tr v-for="(row, index) in outputs[id]!.rows" :key="index">
              <td v-for="col in outputs[id]!.columns" :key="col.name">{{ row[col.name] ?? 'NULL' }}</td>
            </tr></tbody>
          </table>
        </template>
      </div>
    </article>
  </div>
</template>

<style scoped>
.topics, article a { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
button { border: 1px solid var(--sql-line); border-radius: 8px; padding: 6px 13px; font-size: 14px; }
button:hover { border-color: var(--vp-c-brand-1); }
button:disabled { opacity: .65; }
button[aria-pressed=true], article button { color: #fff; background: var(--doc-action-bg); }
.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: 14px; }
article { padding: 16px; min-width: 0; border: 1px solid var(--sql-line); border-radius: 12px; }
article a { text-decoration: none; font-weight: 650; }
article pre { line-height: 1.6; margin: 14px 0; overflow: auto; background: var(--vp-c-bg-soft); padding: 12px; border-radius: 7px; }
article pre code { background: transparent; font-size: 13px; padding: 0; }
.output { overflow: auto; max-height: 400px; }
small { display: block; margin-top: 14px; color: var(--vp-c-text-2); }
table { margin-block: 5px; font-size: 13px; }
td { white-space: pre; font-family: var(--vp-font-family-mono); }
[role=alert] { color: var(--sql-danger); overflow-wrap: anywhere; }
</style>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { EngineWorkerClient } from '../../.vitepress/theme/runtime/EngineWorkerClient';
import type { ExecutionResult } from '../../.vitepress/theme/runtime/types';

const props = defineProps<{ source: string; title: string }>();
const sql = ref(props.source);
const busy = ref(false);
const error = ref('');
const results = ref<ExecutionResult[]>([]);
let client: EngineWorkerClient | undefined;

function clearOutput() {
  results.value = [];
  error.value = '';
}

async function run() {
  if (busy.value || !sql.value.trim()) return;
  clearOutput();
  busy.value = true;
  try {
    client = new EngineWorkerClient('sqlite');
    await client.init({ persistence: 'memory', workspaceId: 'operations', seedId: 'lessons' });
    results.value = await client.execute(sql.value, 100);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    client?.dispose();
    client = undefined;
    busy.value = false;
  }
}

onBeforeUnmount(() => client?.dispose());
</script>

<template>
  <section class="dataset" :aria-label="title">
    <header>
      <strong>{{ title }}</strong>
      <span>SQLite · 临时工作区</span>
    </header>
    <textarea v-model="sql" :aria-label="title + ' SQL'" rows="15" spellcheck="false"
      :readonly="busy" @input="clearOutput" @keydown.ctrl.enter.prevent="run" @keydown.meta.enter.prevent="run" />
    <div class="actions">
      <button type="button" :disabled="busy || sql === source" @click="sql = source; clearOutput()">恢复示例</button>
      <button type="button" :disabled="busy || !sql.trim()" class="run" @click="run">
        {{ busy ? '执行中…' : '运行 SQL' }}
      </button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-for="(result, index) in results" :key="index" class="output">
      <div role="status">{{ result.message }}{{ result.truncated ? '，仅显示前 100 行' : '' }}</div>
      <table v-if="result.columns.length">
        <thead><tr><th v-for="column in result.columns" :key="column.name" scope="col">{{ column.name }}</th></tr></thead>
        <tbody>
          <tr v-for="(row, i) in result.rows" :key="i">
            <td v-for="column in result.columns" :key="column.name">{{ row[column.name] ?? 'NULL' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.dataset {
  overflow: hidden;
  margin: 20px 0;
  border: 1px solid var(--sql-line);
  border-radius: 12px;
  background: var(--sql-panel);
  font-size: 14px;
  line-height: 1.5;
}
.dataset header, .actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
}
.dataset header span { font-size: 12px; color: var(--vp-c-text-2); }
.dataset textarea {
  display: block;
  width: 100%;
  resize: vertical;
  padding: 12px 16px;
  background: var(--sql-editor-bg);
  color: var(--sql-editor-text);
  font-family: var(--vp-font-family-mono);
  line-height: 1.55;
  font-size: 13px;
  white-space: pre;
  overflow: auto;
}
.dataset textarea:focus-visible { outline-offset: -2px; }
.actions { justify-content: flex-end; }
.actions button {
  padding: 8px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
}
.actions .run { color: var(--doc-action-text); background: var(--doc-action-bg); }
.actions button:disabled { opacity: .6; cursor: default; }
.dataset p {
  padding: 12px 16px;
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--sql-danger);
}
.output { padding: 12px 16px; background: var(--vp-c-bg); }
.output table { overflow: auto; display: block; max-height: 360px; margin: 8px 0; white-space: nowrap; }
.output th, .output td { padding: 6px 9px; font-size: 13px; }
</style>

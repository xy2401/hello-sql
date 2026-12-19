<script setup lang="ts">
import type { Answer } from '../runtime/exerciseJudge';
defineProps<{ title: string; answer: Answer }>();
</script>

<template>
  <section>
    <strong>{{ title }}</strong> · {{ answer.rows.length }} 行
    <div class="result-scroll" tabindex="0" :aria-label="title">
      <table>
        <thead><tr><th v-for="(name, i) in answer.columns" :key="i" scope="col">{{ name }}</th></tr></thead>
        <tbody>
          <tr v-for="(row, index) in answer.rows" :key="index">
            <td v-for="(value, i) in row" :key="i">
              <em v-if="value === null">NULL</em><span v-else>{{ value === '' ? "''" : value }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
section { min-width: 0; color: var(--sql-muted); font-size: 13px; }
.result-scroll { margin-top: 4px; max-height: 265px; overflow: auto; border: 1px solid var(--sql-line); border-radius: 9px; }
table { display: table; width: 100%; margin: 0; color: var(--sql-ink); border-collapse: separate; border-spacing: 0; }
th, td { text-align: left; white-space: nowrap; padding: 6px 11px; border: 0; font-size: 13px; line-height: 21px; }
th { position: sticky; top: 0; color: var(--sql-muted); background: var(--sql-panel); font-family: var(--vp-font-family-mono); }
td { border-top: 1px solid var(--sql-line); font-variant-numeric: tabular-nums; }
em { color: var(--sql-muted); }
</style>

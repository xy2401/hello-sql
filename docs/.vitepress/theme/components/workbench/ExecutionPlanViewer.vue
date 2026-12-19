<script setup lang="ts">
import { computed } from 'vue';
import type { ExecutionResult } from '../../runtime/types';

const props = defineProps<{ rows: ExecutionResult['rows'] }>();

function classify(detail: string) {
  if (detail.startsWith('USE TEMP B-TREE')) return '临时 B 树';
  if (detail.startsWith('SCAN')) return '扫描';
  if (detail.startsWith('SEARCH')) return '条件查找';
  if (detail.includes('SUBQUERY')) return '子查询';
  return '计划节点';
}

const nodes = computed(() => {
  // SQLite emits parents before their children. Keep the original plan order
  // even if the user sorts or filters the raw result table below the tree.
  const depths = new Map<number, number>();
  return props.rows.map(row => {
    const depth = (depths.get(Number(row.parent)) ?? -1) + 1;
    depths.set(Number(row.id), depth);
    return { id: row.id, depth, detail: String(row.detail), label: classify(String(row.detail)) };
  });
});
</script>

<template>
  <details class="query-plan" open>
    <summary>SQLite 执行计划 · {{ rows.length }} 个节点</summary>
    <ol aria-label="执行计划树">
      <li v-for="(node, index) in nodes" :key="index" :style="{ marginLeft: Math.min(6, node.depth) * 1.1 + 'rem' }">
        <span :class="{ temp: node.label === '临时 B 树' }">{{ node.label }}</span>
        <code>{{ node.detail }}</code>
      </li>
    </ol>
    <p v-if="nodes.some(node => node.detail.includes('TEMP B-TREE FOR ORDER BY'))">
      SQLite 需要额外排序。试试让索引的前缀匹配等值条件，再按所需的排序列排列。
    </p>
  </details>
</template>

<style scoped>
.query-plan { padding: .65rem .8rem; background: var(--sql-panel); font-size: .78rem; }
summary { font-weight: 650; cursor: pointer; }
.query-plan ol { list-style: none; margin: .5rem 0 0 .35rem; padding: 0; max-height: 200px; overflow: auto; }
.query-plan li { position: relative; display: flex; align-items: center; gap: .55rem; padding: .28rem .15rem .28rem .9rem; margin-block: 0; border-left: 1px solid var(--vp-c-divider); }
.query-plan li::before { position: absolute; left: 0; width: .8rem; content: ''; border-top: 1px solid var(--vp-c-divider); }
.query-plan span { flex: none; padding: .15rem .35rem; border-radius: .3rem; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
.query-plan .temp { color: var(--sql-warning-text); background: var(--sql-warning-bg); }
.query-plan code { white-space: pre-wrap; word-break: break-word; font-size: .75rem; background: transparent; }
.query-plan p { margin: .35rem 0 0; color: var(--vp-c-text-2); font-size: .76rem; line-height: 1.5; }
</style>

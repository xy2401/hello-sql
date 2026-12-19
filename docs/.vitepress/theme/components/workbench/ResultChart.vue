<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { asNumber, chartSeries } from '../../runtime/resultChart';
import type { ExecutionResult } from '../../runtime/types';

const props = defineProps<{ rows: ExecutionResult['rows']; columns: ExecutionResult['columns'] }>();
const names = computed(() => props.columns.map(column => column.name));
const numbers = computed(() => names.value.filter(name =>
  props.rows.slice(0, 16).some(row => asNumber(row[name]) !== undefined)));
const metric = ref('');
const label = ref('');
const mode = ref<'bar' | 'line' | 'pie'>('bar');
const series = computed(() => chartSeries(props.rows, metric.value, label.value));
const width = computed(() => 330 / Math.max(1, series.value.marks.length));

watch(numbers, list => {
  if (!list.includes(metric.value)) metric.value = list.find(name => !/(^|_)id$/i.test(name)) ?? list[0] ?? '';
}, { immediate: true });
watch(names, list => {
  label.value = list.find(name => !numbers.value.includes(name)) ?? list.find(name => name !== metric.value) ?? '';
}, { immediate: true });
watch(() => series.value.canPie, allowed => {
  if (!allowed && mode.value === 'pie') mode.value = 'bar';
});
</script>

<template>
  <details v-if="numbers.length && series.marks.length" class="result-chart">
    <summary>图表预览 · {{ metric }}</summary>
    <div class="chart-actions">
      <label>图形<select v-model="mode">
        <option value="bar">柱状图</option>
        <option value="line">折线图</option>
        <option value="pie" :disabled="!series.canPie">占比图</option>
      </select></label>
      <label>标签<select v-model="label">
        <option value="">行号</option>
        <option v-for="name in names" :key="name" :value="name">{{ name }}</option>
      </select></label>
      <label>数值<select v-model="metric">
        <option v-for="name in numbers" :key="name" :value="name">{{ name }}</option>
      </select></label>
    </div>
    <svg viewBox="0 0 520 190" role="img" :aria-label="metric + ' 的查询结果图'">
      <g v-if="mode === 'pie'" transform="rotate(-90 260 95)">
        <circle v-for="(point, index) in series.marks" :key="index" cx="260" cy="95" r="68" fill="none"
          :stroke="point.color" stroke-width="34" pathLength="100" :stroke-dasharray="`${point.percent} 100`" :stroke-dashoffset="-point.offset">
          <title>{{ point.name }} · {{ point.percent.toFixed(1) }}%</title>
        </circle>
      </g>
      <g v-else>
        <line x1="0" :y1="series.baseline" x2="520" :y2="series.baseline" stroke="var(--vp-c-text-3)" />
        <polyline v-if="mode === 'line'" :points="series.marks.map(p => p.x + ',' + p.y).join(' ')" stroke="var(--vp-c-brand-1)" stroke-width="2.5" fill="none" />
        <g v-for="(point, index) in series.marks" :key="index" fill="var(--vp-c-brand-1)">
          <title>{{ point.name }} · {{ point.text }}</title>
          <rect v-if="mode === 'bar'" :x="point.x - width / 2" :width="width" :y="Math.min(point.y, series.baseline)" :height="Math.abs(point.y - series.baseline)" rx="2" />
          <circle v-else :cx="point.x" :cy="point.y" r="4" />
          <text :x="point.x" y="183" text-anchor="middle" font-size="13" fill="var(--vp-c-text-2)">{{ index + 1 }}</text>
          <text v-if="series.marks.length <= 8 && point.text.length <= 8" :x="point.x" :y="point.y + (point.value < 0 ? 12 : -8)" text-anchor="middle" font-size="12" fill="var(--vp-c-text-1)">{{ point.text }}</text>
        </g>
      </g>
    </svg>
    <div class="key">
      <span v-for="(point, index) in series.marks" :key="index">
        <i v-if="mode === 'pie'" :style="{ backgroundColor: point.color }"></i><b v-else>{{ index + 1 }}</b>
        {{ point.name }} · {{ point.text }}<template v-if="mode === 'pie'"> ({{ point.percent.toFixed(1) }}%)</template>
      </span>
    </div>
    <p>按表格当前顺序取前 16 行，跳过空值和非数值。占比仅根据图中数据计算。</p>
  </details>
</template>

<style scoped>
.result-chart { padding: .58rem .75rem; border-bottom: 1px solid var(--sql-line); background: var(--sql-panel); font-size: .76rem; }
summary { font-weight: 650; color: var(--vp-c-brand-1); overflow-wrap: anywhere; cursor: pointer; }
.chart-actions, .key { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem 1rem; }
.chart-actions { margin: .6rem 0; }
select { margin-left: .4rem; max-width: 12rem; appearance: auto; background: var(--vp-c-bg); padding: .25rem; border-radius: .35rem; }
svg { display: block; max-width: 560px; width: 100%; margin: auto; }
.key { margin-top: .6rem; min-width: 0; }
.key span { overflow-wrap: anywhere; }
.key i { display: inline-block; width: .68rem; height: .68rem; border-radius: 50%; }
.key b { color: var(--vp-c-brand-1); }
.result-chart p { margin: .6rem 0 0; font-size: .72rem; line-height: 1.5; color: var(--vp-c-text-2); }
</style>

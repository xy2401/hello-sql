<script setup lang="ts">
import { computed, ref } from 'vue';
import { rankVectors, records } from './vectorSearch';

const angle = ref(0);
const k = ref(2);
const booksOnly = ref(true);
const model = computed(() => rankVectors(angle.value, booksOnly.value, k.value));
const ids = (rows: Array<{ id: number }>) => rows.map(item => item.id + ' 号').join('、') || '无命中';
const inResult = (id: number) => model.value.before.some(item => item.id === id);
const missed = computed(() => model.value.before.filter(row => !model.value.after.some(item => item.id === row.id)));
function reset() {
  angle.value = 0;
  k.value = 2;
  booksOnly.value = true;
}
</script>

<template>
  <section class="demo" aria-label="向量计算器">
    <header><strong>余弦相似度 · 本地计算</strong><button @click="reset">恢复初始值</button></header>
    <div class="content">
      <svg viewBox="0 0 245 220" role="img" aria-label="三个固定单位向量与可调查询方向">
        <g class="axes">
          <path d="M32 12 V183 H219 M32 33 A150 150 0 0 1 182 183" />
          <path stroke-dasharray="3 4" d="M32 108H182 M107 33V183 M32 33V183H182V33Z" />
        </g>
        <g v-for="p in records" :key="p.id" :class="{ muted: booksOnly && p.kind === 'video' }">
          <line x1="32" y1="183" :x2="32 + p.x * 150" :y2="183 - p.y * 150" />
          <circle :cx="32 + p.x * 150" :cy="183 - p.y * 150" r="5" />
          <text :x="41 + p.x * 150" :y="179 - p.y * 150">{{ p.id }} 号</text>
        </g>
        <g class="query" :transform="'rotate(' + -angle + ' 32 183)'">
          <path d="M32 183H164" stroke-width="3" />
          <path d="M174 183L162 177V189Z" />
        </g>
        <circle cx="32" cy="183" r="3" />
        <text x="25" y="200">0</text><text x="178" y="200">1</text><text x="15" y="38">1</text>
      </svg>
      <div>
        <label>查询方向 {{ angle }}°　[{{ model.x.toFixed(2) }}, {{ model.y.toFixed(2) }}]
          <input v-model.number="angle" aria-label="查询方向" type="range" min="0" max="90">
        </label>
        <div class="controls">
          <label><input type="checkbox" v-model="booksOnly"> 只看图书</label>
          <label>取前 <select aria-label="近邻数量" v-model="k">
            <option v-for="n in 3" :key="n" :value="n">{{ n }}</option>
          </select> 名</label>
        </div>
        <div class="record" v-for="p in model.ranked" :key="p.id" :class="{ picked: inResult(p.id) }">
          <span>{{ p.id }} 号 · {{ p.kind === 'book' ? '图书' : '视频' }}</span>
          <span>[{{ p.x }}, {{ p.y }}]</span><b>{{ p.score.toFixed(3) }}</b>
        </div>
      </div>
    </div>
    <div class="out" aria-live="polite">
      <div>候选集内取前 {{ k }} 名　<strong>{{ ids(model.before) }}</strong></div>
      <div>全库取前 {{ k }} 名再过滤　<strong>{{ ids(model.after) }}</strong></div>
      <div class="explain">{{ missed.length ? '先截断会漏掉 ' + ids(missed) + '。' : '这次两种方法的结果相同。' }} 同分按编号升序。</div>
    </div>
  </section>
</template>

<style scoped>
.demo { border: 1px solid var(--sql-line); border-radius: 14px; padding: 18px; font-size: 14px; }
header, .controls, .record { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; }
.content { display: grid; grid-template-columns: .84fr 1.16fr; gap: 12px; align-items: center; margin-block: 15px; }
svg { display: block; width: 100%; max-width: 280px; margin: auto; fill: var(--vp-c-text-1); }
.axes, line { fill: none; stroke: var(--vp-c-text-3); }
.axes { opacity: .5; }
.muted { opacity: .48; }
.query { fill: var(--vp-c-brand-1); stroke: var(--vp-c-brand-1); }
input { accent-color: var(--vp-c-brand-1); }
input[type=range] { width: 100%; display: block; margin-block: 12px; }
button, select { padding: 3px 9px; appearance: auto; font-size: 14px; border: 1px solid var(--sql-line); border-radius: 6px; color: var(--vp-c-text-1); background: var(--vp-c-bg); }
.controls { margin-bottom: 12px; }
.record { padding: 5px 8px; border-radius: 6px; font-variant-numeric: tabular-nums; }
.picked { background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); }
.out { padding: 12px; border-radius: 8px; background: var(--vp-c-bg-soft); }
.explain { color: var(--vp-c-brand-1); font-weight: 600; }
@media(max-width: 630px) { .content { grid-template-columns: 1fr; } }
</style>

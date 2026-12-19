<script setup lang="ts">
import { computed, ref } from 'vue';
import { buildTree, scan, type Page } from './btree';

const initial = [22, 5, 40, 11, 16, 31, 8, 25, 35, 50, 18, 14];
const keys = ref(initial.slice());
const capacity = ref(3);
const low = ref(11);
const high = ref(25);
const key = ref(13);
const message = ref('');
const tree = computed(() => buildTree(keys.value, capacity.value));
const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= 999;
const range = computed(() => valid(low.value) && valid(high.value) && low.value <= high.value
  ? scan(tree.value.levels, low.value, high.value) : undefined);
// Lay out leaves first, then center each parent over its actual children.
const layout = computed(() => {
  const levels = tree.value.levels;
  const x = new Map<Page, number>();
  const links: { x1: number; y1: number; x2: number; y2: number; child: Page }[] = [];
  let width = 0;
  for (const leaf of levels.at(-1)!) {
    const size = Math.max(1, leaf.keys.length) * 36 + 32;
    x.set(leaf, width + size / 2);
    width += size;
  }
  for (let i = levels.length - 2; i >= 0; i--) {
    for (const page of levels[i]) {
      const positions = page.children.map(child => x.get(child)!);
      const center = (positions[0] + positions.at(-1)!) / 2;
      x.set(page, center);
      page.children.forEach((child, j) => links.push({
        x1: center, y1: i * 80 + 36, x2: positions[j], y2: (i + 1) * 80, child,
      }));
    }
  }
  return { width, height: (levels.length - 1) * 80 + 38, x, links };
});
function insert() {
  const before = tree.value.splits;
  keys.value.push(key.value);
  const count = tree.value.splits - before;
  message.value = count ? `插入 ${key.value}，触发 ${count} 次分裂。` : `插入 ${key.value}，原页仍有空间。`;
}
function removeKey() {
  keys.value = keys.value.filter(item => item !== key.value);
  message.value = `已移除 ${key.value} 并重建示意树。`;
}
function reset() {
  keys.value = initial.slice();
  capacity.value = 3;
  low.value = 11;
  high.value = 25;
  key.value = 13;
  message.value = '';
}
</script>

<template>
  <div class="tree">
    <div class="controls">
      <label>每页最多
        <select v-model="capacity" @change="message = ''">
          <option v-for="n in [2, 3, 4, 5]" :key="n" :value="n">{{ n }} 个键</option>
        </select>
      </label>
      <label>键值 <input v-model.number="key" type="number" min="0" max="999"></label>
      <button :disabled="!valid(key) || keys.includes(key) || keys.length >= 30" @click="insert">插入</button>
      <button :disabled="!keys.includes(key)" @click="removeKey">移除</button>
      <button @click="reset">恢复初始数据</button>
    </div>
    <div class="controls">
      <label>起点 <input v-model.number="low" type="number" min="0" max="999"></label>
      <label>终点 <input v-model.number="high" type="number" min="0" max="999"></label>
      <button :disabled="!valid(key)" @click="low = high = key">按键值点查</button>
    </div>
    <div role="status">
      <p v-if="message">{{ message }}</p>
      <template v-if="range">
        <p>命中 {{ range.matches.length }} 条 · {{ range.matches.join('、') || '没有匹配键' }}</p>
        <p>访问 {{ range.visited.size }} 页（含内部页） · 全扫需要逐页查看 {{ tree.levels.at(-1)!.length }} 个叶页</p>
      </template>
      <p v-else>请输入 0 到 999 的整数，终点不能小于起点。</p>
    </div>
    <div class="viewport" tabindex="0" aria-label="树形索引，青色框表示访问过的页">
      <div class="sheet" :style="{ width: layout.width + 'px', height: layout.height + 'px' }">
        <svg :width="layout.width" :height="layout.height" aria-hidden="true">
          <line v-for="(edge, k) in layout.links" :key="k"
            :x1="edge.x1" :x2="edge.x2" :y1="edge.y1" :y2="edge.y2"
            :class="{ path: range?.visited.has(edge.child) && (edge.child.children.length || edge.child === range.first) }" />
        </svg>
        <div v-for="(level, i) in tree.levels" :key="i" class="layer">
          <div v-for="(page, j) in level" :key="j" class="node" :style="{ left: layout.x.get(page) + 'px', top: i * 80 + 'px' }"
            :class="{ visited: range?.visited.has(page), linked: j > 0 && !page.children.length && range?.visited.has(page) && page !== range.first }">
            <span v-for="value in page.keys" :key="value" :class="{ hit: !page.children.length && range?.matches.includes(value) }">{{ value }}</span>
            <span v-if="!page.keys.length">空</span>
          </div>
        </div>
      </div>
    </div>
    <small>青色边框标记访问过的页，实心格标记命中的叶键。使用 0 到 999 之间的整数，最多保留 30 个不同键。</small>
  </div>
</template>

<style scoped>
.tree { padding: 15px; border: 1px solid var(--sql-line); border-radius: 12px; font-size: 14px; }
.controls, .layer, .node { display: flex; align-items: center; }
.controls { gap: 10px; flex-wrap: wrap; margin-bottom: 11px; }
button, input, select { padding: 4px 9px; background: var(--vp-c-bg); color: var(--vp-c-text-1); border: 1px solid var(--vp-c-divider); border-radius: 7px; }
input { width: 70px; }
select { appearance: auto; }
button:disabled { opacity: .45; }
button:hover:enabled { border-color: var(--vp-c-brand-1); }
p { margin: 4px 0; font-size: 14px; }
.viewport { overflow-x: auto; padding: 20px 0; }
.sheet { position: relative; margin-inline: auto; }
line { stroke: var(--vp-c-text-3); stroke-width: 1; }
line.path { stroke: var(--vp-c-brand-1); stroke-width: 2.5; }
.node { position: absolute; height: 38px; transform: translateX(-50%); border: 2px solid var(--vp-c-divider); border-radius: 7px; background: var(--vp-c-bg-soft); }
.layer:last-child .node + .node::after { content: '→'; position: absolute; left: -23px; color: var(--vp-c-text-2); }
.layer:last-child .node.linked::after { color: var(--vp-c-brand-1); font-weight: bold; }
.visited { border-color: var(--vp-c-brand-1); }
.node span { width: 36px; flex: none; text-align: center; padding: 3px; font-family: var(--vp-font-family-mono); }
.hit { background: var(--doc-action-bg); color: white; }
small { font-size: 12px; color: var(--vp-c-text-2); }
</style>

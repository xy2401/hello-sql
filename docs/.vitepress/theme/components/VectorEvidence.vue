<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { withBase } from 'vitepress';
import { data } from '../data/vectorEvidence.data';
import { vectorProducts } from '../data/vectorProducts';
import DatabaseLogo from './DatabaseLogo.vue';

const props = defineProps<{ product?: string }>();
const controls = ref<HTMLElement>();
const products = vectorProducts.filter(item => data.records[item.slug]);
const selection = ref(props.product ?? (data.records.mongodb ? 'mongodb' : products[0]?.slug));
const current = computed(() => products.find(item => item.slug === selection.value));
const record = computed(() => data.records[selection.value]);
const queryIndex = ref(0);
const query = computed(() => data.queries[queryIndex.value]);
const since = ref(0);
const approximate = ref(false);
const expect = computed(() => since.value ? query.value.recent : query.value.top);
const modes = computed(() => record.value?.reports?.filter(m => m.minYear === since.value) ?? []);
const hasApproximate = computed(() => modes.value.some(m => !m.exact));
const report = computed(() => modes.value.find(m => m.exact === !(approximate.value && hasApproximate.value)));
const hits = computed(() => {
  const found = report.value?.queries.find(q => q.row === query.value.row)
    ?? record.value?.ranking?.find(q => q.row === query.value.row && q.minYear === since.value);
  return found?.top.map(([key, score], rank) => {
    const film = expect.value.find(movie => movie.key === key);
    return { key, score, rank, film, expected: expect.value[rank] };
  }) ?? [];
});
const percent = (x: number) => (x * 100).toFixed(0) + '%';
const source = computed(() => record.value?.execution === 'local-wsl' ? 'WSL' : 'GitHub Actions');
const durations = computed(() => products.flatMap(product =>
  (data.records[product.slug]?.reports ?? []).filter(r => r.minYear === since.value).map(row => ({
    name: product.name, id: product.id, slug: product.slug, ...row,
  }))
));
const modeName: Record<string, string> = {
  exact: '精确扫描', ann: 'ANN', hnsw: 'HNSW 请求', cosine: '余弦扫描', flat: 'FLAT', sai: 'SAI 近似检索',
};
async function choose(slug: string, exact: boolean) {
  selection.value = slug;
  approximate.value = !exact;
  await nextTick();
  controls.value?.querySelector('select')?.focus({ preventScroll: true });
  controls.value?.scrollIntoView({ block: 'start', behavior: 'instant' });
}
</script>

<template>
  <section v-if="current && record" class="movie-evidence" aria-label="电影向量检索结果">
    <div ref="controls" class="movie-controls">
      <label v-if="!product">数据库
        <select v-model="selection" @change="approximate = false">
          <option v-for="item in products" :key="item.slug" :value="item.slug">
            {{ item.name }}{{ data.records[item.slug]?.method === 'ordinary-sql' ? ' · 普通 SQL 精算' : '' }}
          </option>
        </select>
      </label>
      <label>查询电影
        <select v-model="queryIndex">
          <option v-for="(film, i) in data.queries" :key="film.row" :value="i">{{ film.title }} ({{ film.year }})</option>
        </select>
      </label>
      <label>年份范围
        <select v-model="since">
          <option :value="0">全部年份</option>
          <option :value="2000">2000 年起</option>
        </select>
      </label>
      <label v-if="hasApproximate">检索模式
        <select v-model="approximate">
          <option :value="false">精确检索</option>
          <option :value="true">近似检索</option>
        </select>
      </label>
    </div>
    <p class="movie-product">
      <DatabaseLogo :id="current.id" :size="22" />
      <strong>{{ current.name }} {{ record.version }}</strong>
      <span>{{ source }} · {{ record.engine.name === 'podman' ? 'Podman' : 'Docker' }} {{ record.engine.version }}</span>
    </p>
    <p aria-live="polite" class="movie-result">
      {{ query.title }} · {{ since ? '2000 年起' : '全部年份' }} ·
      {{ report ? modeName[report.mode] : record.method === 'ordinary-sql' ? '普通 SQL 精算' : '精确计算' }} ·
      命中参考前五名 {{ hits.filter(hit => hit.film).length }} / {{ expect.length }}
    </p>
    <table>
      <thead><tr><th>名次</th><th>实测电影</th><th>分数</th><th>全量扫描同名次</th><th>参考分数</th></tr></thead>
      <tbody>
        <tr v-for="hit in hits" :key="hit.key">
          <td>{{ hit.rank + 1 }}</td>
          <td>{{ hit.film ? hit.film.title + ' (' + hit.film.year + ')' : '电影键 ' + hit.key }}</td>
          <td data-label="实测分数">{{ hit.score.toFixed(7) }}</td>
          <td data-label="参考电影">{{ hit.expected.title }}</td><td data-label="参考分数">{{ hit.expected.score.toFixed(7) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="report">本模式在所选年份范围的 4 部查询电影上，平均 Recall@5 为 {{ percent(report.recall) }}。
      {{ report.count }} 次计时的 P50 为 {{ report.p50.toFixed(2) }} ms，P95 为 {{ report.p95.toFixed(2) }} ms。</p>
    <p v-else>
      <template v-if="record.method === 'ordinary-sql'">在数据库中展开 JSON 坐标并计算余弦，未调用原生向量函数或向量索引。</template>
      这份记录验证了 {{ record.ranking?.length }} 组排名与分数，未采集逐次查询耗时。
    </p>
    <p v-if="record.details?.indexed">采集时服务报告 {{ record.details.indexed }} 条向量已建索引。单次请求的实际执行路径取决于查询规划器。</p>
    <a v-if="!product" :href="withBase('/products/' + current.slug + '/vectors#movies')">查看 {{ current.name }} 采集源码 →</a>
    <details>
      <summary>复现实验与原始记录</summary>
      <p>以 WSL 中的 Hello SQL 仓库为工作目录。先准备同摘要向量文件与锁定镜像，再运行以下命令。</p>
      <pre tabindex="0"><code>npm run collect:vectors -- {{ current.slug }}</code></pre>
      <dl>
        <dt>采集时间</dt><dd>{{ record.capturedAt }}</dd>
        <dt>原始记录</dt><dd>{{ record.sourceFile }}.example.json</dd>
        <dt>向量文件 SHA-256</dt><dd>{{ data.dataset.sha256 }}</dd>
        <dt>产品提交</dt><dd>{{ record.sourceSha }}</dd>
        <dt>工具提交</dt><dd>{{ record.toolSha }}</dd>
        <dt>数据库镜像</dt><dd>{{ record.imageRef }}</dd>
        <dt>镜像 ID</dt><dd>{{ record.imageId }}</dd>
      </dl>
    </details>
    <template v-if="!product">
      <h3>按年份范围比较计时</h3>
      <p>表格随年份切换，每行汇总四部电影。点击模式可查看该组查询的前五名。</p>
      <table>
        <thead><tr><th>数据库</th><th>模式</th><th>样本</th><th>Recall@5</th><th>P50 (ms)</th><th>P95 (ms)</th></tr></thead>
        <tbody>
          <tr v-for="m in durations" :key="m.slug + m.mode"
            :class="{ active: m.slug === selection && m.mode === report?.mode }">
            <td>{{ m.name }}</td>
            <td><button type="button" :aria-label="m.name + ' ' + modeName[m.mode]"
              @click="choose(m.slug, m.exact)">{{ modeName[m.mode] }}</button></td>
            <td data-label="样本">{{ m.count }}</td><td data-label="Recall@5">{{ percent(m.recall) }}</td>
            <td data-label="P50 (ms)">{{ m.p50.toFixed(2) }}</td><td data-label="P95 (ms)">{{ m.p95.toFixed(2) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </section>
  <p v-else>当前没有可通过校验的电影检索记录。</p>
</template>

<style scoped>
.movie-evidence { min-width: 0; font-variant-numeric: tabular-nums; container-type: inline-size; }
.movie-controls, .movie-product { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.movie-controls { padding: 14px; border: 1px solid var(--vp-c-divider); border-radius: 10px; background: var(--vp-c-bg-soft); scroll-margin-top: 120px; }
.movie-controls label { display: grid; gap: 5px; max-width: 100%; color: var(--vp-c-text-2); font-size: .85rem; }
.movie-controls select {
  appearance: auto;
  min-width: 0;
  max-width: 100%;
  padding: 7px;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
}
.movie-evidence :focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
.movie-product span, .movie-evidence dl { color: var(--vp-c-text-2); font-size: .85rem; }
.movie-evidence .movie-result { color: var(--vp-c-brand-1); font-weight: 600; }
.movie-evidence summary, .movie-evidence button { color: var(--vp-c-brand-1); cursor: pointer; font-weight: 600; }
.movie-evidence button { text-decoration: underline; text-underline-offset: 3px; }
.movie-evidence .active { background: var(--vp-c-brand-soft); }
.movie-evidence table { white-space: nowrap; }
.movie-evidence dd { margin: 2px 0 10px; overflow-wrap: anywhere; }
.movie-evidence dt { font-weight: 600; }
@container (max-width: 640px) {
  .movie-evidence thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .movie-evidence tbody { display: grid; gap: 10px; }
  .movie-evidence tr { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; border: 1px solid var(--vp-c-divider); border-radius: 10px; padding: 12px; }
  .movie-evidence td { padding: 0; border: 0; white-space: normal; font-weight: 600; }
  .movie-evidence td[data-label] { grid-column: 1 / -1; display: flex; justify-content: space-between; text-align: right; gap: 8px; font-weight: 400; }
  .movie-evidence td[data-label]::before { content: attr(data-label); color: var(--vp-c-text-2); white-space: nowrap; }
}
@container (max-width: 520px) {
  .movie-controls label { width: 100%; }
}
</style>

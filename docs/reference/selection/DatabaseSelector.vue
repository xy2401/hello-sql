<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import DatabaseLogo from '../../.vitepress/theme/components/DatabaseLogo.vue';
import { findManual } from '../../.vitepress/theme/data/additions';
import type { databaseProductBrandIds } from '../../.vitepress/theme/data/databaseBranding';
import { allDatabases } from '../../.vitepress/theme/data/databaseNavigation';
import { vectorProducts } from '../../.vitepress/theme/data/vectorProducts';
import { databaseProfiles } from '../../.vitepress/theme/data/databaseProfiles';
import { engineCatalog } from '../../.vitepress/theme/data/engineCatalog';

type Product = typeof databaseProductBrandIds[number];
const uses = [
  { key: 'transactions', name: '订单与交易', ids: ['postgresql', 'mysql', 'sqlite', 'tidb', 'cockroachdb', 'oceanbase', 'yugabytedb'], check: '模拟两名顾客争抢最后一件商品，验证库存、订单与退款的一致性。' },
  { key: 'analytics', name: '报表与文件分析', ids: ['duckdb', 'clickhouse', 'doris', 'starrocks', 'postgresql'], check: '先按天汇总，再用相同筛选条件做明细查询。区分单机读文件与集群持续导入，比较扫描范围、耗时和峰值内存。' },
  { key: 'distributed', name: '分布式 SQL 与跨区事务', ids: ['oceanbase', 'yugabytedb', 'tidb', 'cockroachdb'], check: '用同一组订单测量本地和跨分区提交延迟，再验证主副本切换期间重试是否会重复扣款。' },
  { key: 'java', name: 'Java 嵌入式与集成测试', ids: ['h2', 'hsqldb'], check: '检查两个 JDBC 连接能否读到同一张表，关闭最后一条连接并重新打开，核对数据的生命周期。' },
  { key: 'desktop', name: '桌面应用与门店系统', ids: ['firebird', 'sqlite', 'h2', 'hsqldb'], check: '验证离线开单、重启恢复与备份还原。如果多台收银机要共享数据，再检查独立服务部署与并发写入。' },
  { key: 'enterprise', name: '企业应用与关系库迁移', ids: ['oracle', 'sql-server', 'mariadb', 'postgresql', 'mysql', 'oceanbase', 'yugabytedb'], check: '先确认应用依赖的驱动、方言和过程语言，再逐条回放关键 SQL，比较类型、排序、隔离级别与结果。' },
  { key: 'vector', name: '向量检索与语义召回', ids: vectorProducts.map(item => item.id), check: '区分数组精算、扩展模块与专用引擎。先核对目标部署能否使用相应接口，再对同一批向量测量过滤前后的召回率、耗时与更新可见性。' },
  { key: 'offline', name: '移动端与离线应用', ids: ['sqlite', 'indexeddb', 'surrealdb', 'couchdb'], check: '断网写入后重启应用，核对数据能否恢复。跨设备同步还要明确服务端与冲突合并策略。' },
  { key: 'documents', name: '商品目录与文档', ids: ['mongodb', 'postgresql', 'couchdb', 'sqlite', 'surrealdb'], check: '为两种结构不同的商品设计查询，验证字段缺失、嵌套数组和更新成本。' },
  { key: 'storage', name: '嵌入式键值与前缀扫描', ids: ['rocksdb', 'leveldb'], check: '把用户编号和时间编码为键，对照点查、前缀扫描和批量写入，测量后台整理期间的读延迟。' },
  { key: 'wide', name: '宽列存储与设备事件', ids: ['hbase', 'cassandra', 'scylladb'], check: '按设备和时间范围读写事件，比较分区分布、热点行键和跨分区扫描量。' },
  { key: 'cache', name: '缓存与排行榜', ids: ['redis', 'valkey'], check: '实测热键和突发流量，核算内存，确认重启时能否从事实源重建。' },
  { key: 'search', name: '全文搜索与日志', ids: ['elasticsearch', 'opensearch', 'sqlite', 'doris'], check: '准备中文短语与带字段的日志，分别验证分词、属性筛选、结果相关性和索引更新延迟。' },
  { key: 'timeseries', name: '时序监控', ids: ['iotdb', 'timescaledb', 'influxdb', 'clickhouse'], check: '测试乱序写入、不同标签基数、保留策略与按时间窗口聚合。' },
  { key: 'graph', name: '图关系与路径', ids: ['neo4j', 'surrealdb', 'postgresql'], check: '用包含环和高连接度节点的样本，对照专用图遍历、记录链接与递归 CTE 的复杂度。' },
] satisfies { key: string; name: string; ids: Product[]; check: string }[];

// A database may support both embedded and server deployments. A browser
// experiment, e.g. PGlite, is separate from this deployment classification.
const localOnly = new Set<Product>(['sqlite', 'indexeddb', 'duckdb', 'rocksdb', 'leveldb']);
const embedded = new Set<Product>([...localOnly, 'h2', 'hsqldb', 'firebird', 'surrealdb', 'milvus']);
const distributed = new Set<Product>([
  'tidb', 'cockroachdb', 'oceanbase', 'yugabytedb', 'clickhouse', 'doris', 'starrocks', 'milvus', 'qdrant',
  'iotdb', 'hbase', 'cassandra', 'scylladb', 'mongodb', 'couchdb', 'redis', 'valkey', 'elasticsearch', 'opensearch',
]);
const modes = [
  { key: 'any', name: '不限' },
  { key: 'local', name: '应用内嵌或浏览器本地' },
  { key: 'server', name: '独立服务器' },
  { key: 'cluster', name: '优先评估分布式部署' },
];
const mode = ref('any');
const use = ref(uses[0].key);
const selected = computed(() => uses.find(item => item.key === use.value) ?? uses[0]);
const candidates = computed(() => selected.value.ids
  .filter(id => {
    if (mode.value === 'local') return embedded.has(id);
    if (mode.value === 'server') return !localOnly.has(id);
    if (mode.value === 'cluster') return distributed.has(id);
    return true;
  })
  .map(id => ({
    profile: databaseProfiles[id], db: allDatabases.find(db => db.id === id)!, manual: findManual(id),
    vector: use.value === 'vector' ? vectorProducts.find(item => item.id === id) : undefined,
  })));

onMounted(() => {
  const params = new URLSearchParams(location.search);
  use.value = uses.find(item => item.key === params.get('use'))?.key ?? uses[0].key;
  mode.value = modes.find(item => item.key === params.get('mode'))?.key ?? 'any';
  watch([use, mode], () => {
    const url = new URL(location.href);
    url.searchParams.set('use', use.value);
    if (mode.value === 'any') url.searchParams.delete('mode');
    else url.searchParams.set('mode', mode.value);
    history.replaceState(history.state, '', url);
  });
});
</script>

<template>
  <div class="settings">
    <label>主要用途
      <select v-model="use"><option v-for="item in uses" :key="item.key" :value="item.key">{{ item.name }}</option></select>
    </label>
    <label>部署偏好
      <select v-model="mode">
        <option v-for="item in modes" :key="item.key" :value="item.key">{{ item.name }}</option>
      </select>
    </label>
  </div>
  <p><strong>建议验证</strong>　{{ selected.check }}</p>
  <p v-if="use === 'vector'">
    <a :href="withBase('/matrix/vector-support')">对照接口和版本条件</a> ·
    <a :href="withBase('/matrix/vector-benchmark')">核对电影检索实测</a>
  </p>
  <p role="status" class="count">{{ selected.name }} · {{ candidates.length }} 个候选产品</p>
  <p v-if="!candidates.length">该用途的预选清单没有匹配项。<button type="button" @click="mode = 'any'">清除部署偏好</button> 或查看<a :href="withBase('/products/')">全部产品</a>。</p>
  <div class="results">
    <section v-for="{ profile, db, manual, vector } of candidates" :key="db.id">
      <div class="name"><DatabaseLogo :id="db.id" :size="34" />
        <a :href="withBase(db.link + '/')">{{ db.name }}</a>
        <small>{{ profile.family }}</small>
      </div>
      <p v-if="vector"><strong>{{ vector.access }}</strong>　{{ vector.storage }} · {{ vector.requirement }}</p>
      <p v-else>{{ profile.positioning }}</p>
      <p><strong>留意</strong>　{{ profile.limitations[0] }}。{{ profile.limitations[1] }}。</p>
      <p v-if="db.id === 'milvus' && mode === 'local'">此处指 Python 进程内的 Milvus Lite，需另行核对与服务版的差异。</p>
      <div class="links">
        <a v-if="vector" :href="withBase(db.link + '/vectors')">向量存储与检索</a>
        <a v-if="manual" :href="withBase(db.link + '/syntax/#example')">查看手册示例</a>
        <a v-else :href="withBase('/reference/examples/?product=' + encodeURIComponent(db.name))">查看采集案例</a>
        <a v-if="profile.liveEngine" :href="withBase('/playground/' + profile.liveEngine)">打开浏览器实验 · {{ engineCatalog[profile.liveEngine].label }}</a>
      </div>
    </section>
  </div>
  <small>同一产品可匹配多种用途和部署方式。分布式选项聚焦分片或集群候选，具体事务范围、授权与高可用条件请对照目标版本。</small>
</template>

<style scoped>
.settings, .name { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; }
.settings { background: var(--sql-panel); padding: 20px; border-radius: 14px; }
label { display: grid; gap: 6px; flex: 1 1 190px; min-width: 0; font-weight: 600; }
select { width: 100%; font-size: 15px; font-weight: 400; color: var(--vp-c-text-1); appearance: auto; border: 1px solid var(--sql-line); border-radius: 7px; padding: 8px; background: var(--vp-c-bg); }
.count { color: var(--vp-c-brand-1); font-weight: 600; }
.results { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr)); gap: 14px; margin: 12px 0; }
section { display: flex; flex-direction: column; border: 1px solid var(--sql-line); border-radius: 12px; padding: 16px; font-size: 15px; }
section p { margin: 7px 0; }
.name { gap: 8px; }
.name a { font-size: 18px; font-weight: 650; text-decoration: none; }
small { color: var(--vp-c-text-2); font-size: 13px; }
.links { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: auto; padding-top: 8px; font-size: 14px; }
button { color: var(--vp-c-brand-1); text-decoration: underline; }
</style>

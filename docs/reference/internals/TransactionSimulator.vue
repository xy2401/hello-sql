<script setup lang="ts">
import { computed, ref, watch } from 'vue';

type Actor = 'A' | 'B';
interface Step {
  actor: Actor;
  statement: string;
  outcome: string;
  note: string;
  stock?: number;
  lock?: Actor | null;
}

const scenario = ref<'read' | 'write'>('read');
const isolation = ref<'READ COMMITTED' | 'REPEATABLE READ'>('READ COMMITTED');
const commits = ref(true);
const cursor = ref(0);
const read = 'SELECT stock FROM inventory WHERE id = 1;';
const deduct = 'UPDATE inventory SET stock = stock - 1 WHERE id = 1 AND stock > 0 RETURNING stock;';

const steps = computed<Step[]>(() => {
  const repeatable = isolation.value === 'REPEATABLE READ';
  const begin = 'BEGIN ISOLATION LEVEL ' + isolation.value + ';';
  const flow: Step[] = [
    {
      actor: 'A', statement: begin, outcome: '事务开始',
      note: '会话 A 先开始事务。此时还没有读取任何商品。',
    },
    {
      actor: 'A', statement: read, outcome: '读到 1 件',
      note: repeatable ? '这条查询建立 A 的事务快照。后续普通查询继续使用它。' : '这条查询的快照中有 1 件库存。下一条普通查询会重新取快照。',
    },
    {
      actor: 'B', statement: 'BEGIN;\n' + deduct, outcome: '返回一行 0 · 未提交', lock: 'B',
      note: 'B 已扣减，持有写锁。外部新查询仍能看到已提交的 1 件。',
    },
  ];

  if (scenario.value === 'read') {
    flow.push({
      actor: 'A', statement: read, outcome: '读到 1 件',
      note: '普通 SELECT 可以读到旧版本。B 还没提交，两种隔离级别都读到 1。',
    });
  } else {
    flow.push({
      actor: 'A', statement: deduct, outcome: '等待 B 释放写锁',
      note: 'A 命中了同一行。写入需要等待，当前还没有拿到返回值。',
    });
  }

  flow.push({
    actor: 'B', statement: commits.value ? 'COMMIT;' : 'ROLLBACK;',
    outcome: commits.value ? '已提交' : '已回滚', stock: commits.value ? 0 : 1, lock: null,
    note: commits.value ? 'B 提交并释放写锁，最新已提交库存为 0。' : 'B 撤销扣减并释放写锁，最新已提交库存仍为 1。',
  });

  if (scenario.value === 'read') {
    flow.push({
      actor: 'A', statement: read, outcome: commits.value && !repeatable ? '读到 0 件' : '读到 1 件',
      note: !commits.value ? 'B 的扣减已撤销，A 仍看到 1 件。'
        : repeatable ? 'A 继续看到旧快照里的 1。切换到读已提交，可以看到同一步的区别。'
          : 'A 的新查询看到 B 已提交的 0。对比首次读取，同一事务两次读到不同值。',
    });
  } else if (!commits.value) {
    flow.push({
      actor: 'A', statement: deduct, outcome: '等待结束 · 返回一行 0', lock: 'A',
      note: '先前等待的 UPDATE 继续执行，原行仍符合条件。现在轮到 A 持锁，扣减还有待提交。',
    });
  } else if (repeatable) {
    flow.push(
      {
        actor: 'A', statement: deduct, outcome: '等待结束 · 40001',
        note: 'B 改写了 A 快照中的目标行，等待中的更新发生序列化失败。不能在这个事务里继续扣减。',
      },
      {
        actor: 'A', statement: 'ROLLBACK;', outcome: '失败事务已结束',
        note: '撤销失败的事务。下一步重新执行整个业务流程，不能沿用上次读到的库存。',
      },
      {
        actor: 'A', statement: begin + '\n' + read, outcome: '重试 · 读到 0 件',
        note: '新事务获得了新快照，发现库存不足，跳过扣减。',
      },
    );
  } else {
    flow.push({
      actor: 'A', statement: deduct, outcome: '等待结束 · 更新 0 行',
      note: '原来的 UPDATE 在 B 提交后重新检查条件，stock > 0 不再成立，A 没有扣到库存。',
    });
  }

  const bought = scenario.value === 'write' && !commits.value;
  flow.push({
    actor: 'A', statement: 'COMMIT;', outcome: '已提交', lock: null,
    stock: bought || commits.value ? 0 : 1,
    note: bought ? 'A 提交，成功扣减一件。B 的操作已经撤销。'
      : commits.value ? '最终只有 B 扣减成功。新事务会看到库存为 0。'
        : '没有提交任何扣减，最终还有 1 件。',
  });
  return flow;
});

watch(scenario, () => { cursor.value = 0; });
watch(steps, value => { cursor.value = Math.min(cursor.value, value.length - 1); }, { flush: 'sync' });
const current = computed(() => steps.value[cursor.value]);
const visibleSteps = computed(() => steps.value.slice(0, cursor.value + 1).reverse());
const latest = (actor: Actor) => visibleSteps.value.find(step => step.actor === actor);
const committed = computed(() => visibleSteps.value.find(step => step.stock !== undefined)?.stock ?? 1);
const lock = computed(() => visibleSteps.value.find(step => step.lock !== undefined)?.lock);
const sessions: Actor[] = ['A', 'B'];
</script>

<template>
  <section class="simulation" aria-label="PostgreSQL 双会话教学模拟">
    <header>PostgreSQL · 教学模拟</header>
    <div class="settings">
      <label>观察场景
        <select v-model="scenario">
          <option value="read">重复读取</option>
          <option value="write">争抢库存</option>
        </select>
      </label>
      <label>A 的隔离级别
        <select v-model="isolation">
          <option value="READ COMMITTED">读已提交</option>
          <option value="REPEATABLE READ">可重复读</option>
        </select>
      </label>
      <label>B 如何结束
        <select v-model="commits">
          <option :value="true">提交</option>
          <option :value="false">回滚</option>
        </select>
      </label>
    </div>
    <div class="facts">
      <span>已提交库存 <b>{{ committed }}</b> 件</span>
      <span>写锁 <b>{{ lock ? '会话 ' + lock : '无' }}</b></span>
    </div>
    <div class="sessions">
      <section v-for="actor in sessions" :key="actor" :class="{ active: actor === current.actor }">
        <strong>会话 {{ actor }}</strong>
        <code>{{ latest(actor)?.statement || '尚未开始' }}</code>
        <span>{{ latest(actor)?.outcome || '待命' }}</span>
      </section>
    </div>
    <div class="explanation" role="status" aria-atomic="true">
      <b>第 {{ cursor + 1 }} / {{ steps.length }} 步 · 会话 {{ current.actor }} · {{ current.outcome }}</b>
      <div>{{ current.note }}</div>
    </div>
    <input v-model.number="cursor" type="range" min="0" :max="steps.length - 1" step="1"
      aria-label="选择事务步骤" :aria-valuetext="'第 ' + (cursor + 1) + ' 步'" />
    <div class="navigation">
      <button type="button" :disabled="cursor === 0" @click="cursor = 0">重头开始</button>
      <button type="button" :disabled="cursor === 0" @click="cursor--">上一步</button>
      <button type="button" :disabled="cursor === steps.length - 1" class="forward" @click="cursor++">下一步</button>
    </div>
  </section>
</template>

<style scoped>
.simulation {
  padding: 18px;
  margin-block: 20px;
  border: 1px solid var(--sql-line);
  border-radius: 14px;
  background: var(--sql-panel);
  color: var(--sql-ink);
  font-size: 14px;
  line-height: 1.6;
}
.simulation header { color: var(--vp-c-brand-1); font-weight: 700; }
.settings, .sessions {
  display: grid;
  gap: 10px;
  margin: 12px 0;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
}
.settings label { color: var(--vp-c-text-2); font-size: 13px; }
.settings select, .navigation button {
  display: block;
  padding: 7px 10px;
  margin-top: 4px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font: inherit;
  cursor: pointer;
}
.settings select { width: 100%; appearance: auto; }
.facts, .navigation { display: flex; flex-wrap: wrap; gap: 12px; }
.facts b { margin-left: 6px; }
.sessions { grid-template-columns: repeat(auto-fit, minmax(min(100%, 214px), 1fr)); }
.sessions section {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--sql-line);
  border-radius: 10px;
  background: var(--vp-c-bg);
}
.sessions .active { border-color: var(--vp-c-brand-1); box-shadow: inset 0 3px var(--vp-c-brand-1); }
.sessions section > code {
  display: block;
  flex: 1;
  min-height: 6em;
  padding: 0;
  background: transparent;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--vp-c-text-1);
  font-size: 13px;
}
.sessions span { color: var(--vp-c-brand-1); font-weight: 600; }
.explanation { min-height: 5em; }
.simulation input { width: 100%; accent-color: var(--doc-action-bg); cursor: pointer; }
.navigation { gap: 6px; }
.navigation button:first-child { margin-right: auto; }
.navigation button.forward { background: var(--doc-action-bg); color: var(--doc-action-text); }
.navigation button:enabled:hover { border-color: var(--vp-c-brand-1); }
.navigation button:disabled { opacity: .48; cursor: default; }
</style>

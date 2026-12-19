<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { withBase } from 'vitepress';
import { lessons } from '../data/lessonExamples';
import SampleQueryCode from './SampleQueryCode.vue';

const props = defineProps<{ id: string }>();
const index = computed(() => lessons.findIndex(item => item.id === props.id));
const lesson = computed(() => lessons[index.value]);
const mounted = ref(false);
const feedback = ref('');
onMounted(() => { mounted.value = true; });

async function copy() {
  try {
    await navigator.clipboard.writeText(lesson.value.sql);
    feedback.value = '已复制';
  } catch {
    feedback.value = '请选中代码手动复制';
  }
}
</script>

<template>
  <section v-if="lesson" class="lesson-example" :aria-label="lesson.title + '示例'">
    <header>
      <span>第 {{ index + 1 }} / {{ lessons.length }} 课 · SQLite</span>
      <button type="button" @click="copy">复制 SQL</button>
    </header>
    <SampleQueryCode v-if="mounted" :code="lesson.sql" language="sql" :label="lesson.title + '示例（只读）'" />
    <pre v-else><code>{{ lesson.sql }}</code></pre>
    <footer>
      <span role="status">{{ feedback || '进入工作台后手动运行' }}</span>
      <a :href="withBase('/playground/sqlite?example=' + lesson.id)">在工作台打开示例 →</a>
    </footer>
  </section>
</template>

<style scoped>
.lesson-example {
  margin-block: 20px;
  overflow: hidden;
  border: 1px solid var(--sql-line);
  border-radius: 12px;
  background: var(--sql-editor-bg);
}
.lesson-example header, .lesson-example footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  gap: 6px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.lesson-example header {
  border-bottom: 1px solid var(--sql-line);
  background: var(--sql-editor-toolbar);
}
.lesson-example button {
  font-weight: 600;
  color: var(--vp-c-brand-1);
}
.lesson-example button:hover { text-decoration: underline; }
.lesson-example pre { white-space: pre-wrap; padding: 10px 14px; }
.lesson-example footer {
  border-top: 1px solid var(--sql-line);
  background: var(--vp-c-bg);
}
.lesson-example a {
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--doc-action-text);
  background: var(--doc-action-bg);
  text-decoration: none;
}
.lesson-example a:hover { background: var(--doc-action-hover-bg); }
</style>

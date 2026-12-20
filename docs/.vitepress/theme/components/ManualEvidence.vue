<script setup lang="ts">
import { computed } from 'vue';
import { data } from '../data/manualEvidence.data';

const props = defineProps<{ id: string }>();
const record = computed(() => data[props.id]);
// Terminal colors are presentation only. The stored streams retain every byte.
const display = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, '');
</script>

<template>
  <section v-if="record" class="manual-evidence" aria-label="手册实测">
    <div class="summary">
      <strong>✓ 校验通过</strong>
      <span>{{ record.version }}</span>
      <span>{{ record.execution === 'local-wsl' ? 'WSL' : 'GitHub Actions' }} ·
        {{ record.engine.name === 'podman' ? 'Podman' : 'Docker' }} {{ record.engine.version }}{{ record.engine.rootless ? ' · Rootless' : '' }}</span>
      <time :datetime="record.capturedAt">{{ record.capturedAt.slice(0, 10) }} UTC</time>
    </div>

    <details>
      <summary>输入文件 · {{ record.sourceFile.split('/').at(-1) }}</summary>
      <pre tabindex="0"><code>{{ record.input }}</code></pre>
    </details>
    <details open>
      <summary>实际输出 · 退出码 {{ record.exitCode }}</summary>
      <pre tabindex="0"><code>{{ display(record.output) }}</code></pre>
      <template v-if="record.stderr">
        <p>标准错误流</p>
        <pre tabindex="0"><code>{{ display(record.stderr) }}</code></pre>
      </template>
    </details>
    <details>
      <summary>复现实验与核对来源</summary>
      <p>在 WSL 中准备好下列镜像，确保 hello-sql 与 hello-docker 位于同一父目录。进入 hello-sql 后运行下方命令。采集器使用临时容器，结束后清理本次实验资源。通过校验后会更新该产品的记录。</p>
      <pre tabindex="0"><code>node scripts/collect-manuals.mjs {{ id }}</code></pre>
      <dl>
        <dt>输入路径</dt><dd>{{ record.sourceFile }}</dd>
        <dt>输入 SHA-256</dt><dd>{{ record.inputSha256 }}</dd>
        <dt>产品提交</dt><dd>{{ record.sourceSha }}</dd>
        <dt>采集器提交</dt><dd>{{ record.toolSha }}</dd>
        <template v-for="(ref, key) in record.images" :key="key">
          <dt>镜像 · {{ key }}</dt><dd>{{ ref }}</dd>
        </template>
        <dt>引擎镜像 ID</dt><dd>{{ record.imageId }}</dd>
        <dt>采集时间</dt><dd>{{ record.capturedAt }}</dd>
      </dl>
      <a v-if="record.workflowUrl" :href="record.workflowUrl">查看采集工作流</a>
      <p>版本探针输出</p>
      <pre tabindex="0"><code>{{ display(record.runtime) }}</code></pre>
      <p>容器内执行命令</p>
      <pre tabindex="0"><code>{{ record.command }}</code></pre>
    </details>
  </section>
  <p v-else>尚无通过校验的实测记录。</p>
</template>

<style scoped>
.manual-evidence {
  margin: 1.25rem 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  overflow: hidden;
  font-size: 0.9rem;
}
.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.8rem;
  padding: 0.8rem 1rem;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
}
.summary strong { color: var(--vp-c-brand-1); }
time { font-size: 0.8rem; }
details { border-top: 1px solid var(--vp-c-divider); padding: 0 1rem; }
summary { cursor: pointer; padding: 0.65rem 0; font-weight: 600; }
.manual-evidence pre {
  max-height: 22rem;
  overflow: auto;
  margin: 0 0 1rem;
  padding: 0.9rem 1rem;
  border-radius: 8px;
  background: var(--vp-code-block-bg);
  line-height: 1.65;
  white-space: pre;
}
.manual-evidence code { padding: 0; color: var(--vp-c-text-1); background: none; }
.manual-evidence p { line-height: 1.65; margin: 0.5rem 0; }
dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.45rem 1rem; }
dt { color: var(--vp-c-text-2); }
dd { margin: 0; overflow-wrap: anywhere; font: 0.8rem/1.6 var(--vp-font-family-mono); }
@media (max-width: 600px) {
  dl { grid-template-columns: 1fr; gap: 0.25rem; }
  dd { margin-bottom: 0.5rem; }
}
</style>

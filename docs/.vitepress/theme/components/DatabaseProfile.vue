<template>
  <article v-if="profile" class="database-profile">
    <section class="profile-hero">
      <div class="profile-facts">
        <div class="profile-fact"><span>数据模型</span><strong>{{ profile.family }}</strong></div>
        <div class="profile-fact"><span>查询接口</span><strong>{{ queryLabel }}</strong></div>
        <div class="profile-fact"><span>许可证</span><strong>{{ profile.license }}</strong></div>
        <div class="profile-fact"><span>本站提供</span><strong>{{ profile.liveEngine ? '浏览器实验' : manualEvidence[props.id] ? '手册实测' : '资料与示例' }}</strong></div>
      </div>
    </section>

    <h2 id="model-and-query">模型与查询语言</h2>
    <div class="profile-columns">
      <section class="profile-section"><h3 id="data-model" class="ignore-header">数据表达</h3><p>{{ profile.model }}</p></section>
      <section class="profile-section"><h3 id="query-language" class="ignore-header">查询方式</h3><p>{{ profile.query }}</p></section>
    </div>

    <h2 id="transactions-indexes-and-scaling">事务、索引与扩展</h2>
    <div class="profile-columns">
      <ProfileList id="transactions" title="事务与一致性" :items="profile.transactions" />
      <ProfileList id="indexes" title="索引与查询优化" :items="profile.indexes" />
      <ProfileList id="scaling" title="复制、分片与扩展" :items="profile.scaling" />
      <ProfileList id="deployment" title="部署形态" :items="profile.deployment" />
    </div>

    <h2 id="use-cases">适用边界</h2>
    <div class="profile-columns">
      <ProfileList id="suitable-for" title="适合" :items="profile.useCases" />
      <ProfileList id="limitations" title="限制" :items="profile.limitations" />
    </div>
    <div class="decision-callout"><strong>选型建议：</strong>{{ profile.recommendation }}</div>
  </article>
  <div v-else class="query-error">未知数据库资料：{{ props.id }}</div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue';
import { data as manualEvidence } from '../data/manualEvidence.data';
import { databaseProfiles } from '../data/databaseProfiles';

const props = defineProps<{ id: string }>();
const profile = computed(() => databaseProfiles[props.id]);
const queryLabel = computed(() => {
  const text = profile.value?.query || '';
  return text.split(/[；。]/)[0] || '产品查询接口';
});

const ProfileList = defineComponent({
  props: { id: { type: String, required: true }, title: { type: String, required: true }, items: { type: Array as PropType<string[]>, required: true } },
  setup(innerProps) {
    return () => h('section', { class: 'profile-section' }, [
      h('h3', { id: innerProps.id, class: 'ignore-header' }, innerProps.title),
      h('ul', innerProps.items.map((item) => h('li', item))),
    ]);
  },
});
</script>

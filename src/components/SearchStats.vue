<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { MergedResults } from '@/types';
import { getDiskTypeName } from '@/utils/diskTypes';

const activeDisk = defineModel<string>('activeDisk', { required: true });
const props = defineProps<{
  total: number;
  mergedResults: MergedResults;
  searchTime?: number;
  mobile: boolean;
}>();

const diskTypes = computed(() => {
  const types = Object.keys(props.mergedResults).sort();
  if (props.mobile && types.includes('magnet')) {
    return ['magnet', ...types.filter(type => type !== 'magnet')];
  }
  return types;
});

const toolbar = ref<HTMLElement>();
const tabRow = ref<HTMLElement>();
const fullSummary = ref<HTMLElement>();
const compact = ref(false);

watch([toolbar, tabRow, fullSummary], ([bar, tabs, summary], _, onCleanup) => {
  if (!bar || !tabs || !summary) return;
  // 始终测量完整文案，避免切到图标后宽度变小又反复切回。
  const observer = new ResizeObserver(() => {
    const style = getComputedStyle(bar);
    const available = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    compact.value = tabs.offsetWidth + summary.offsetWidth + parseFloat(style.columnGap) > available;
  });
  observer.observe(bar);
  observer.observe(tabs);
  observer.observe(summary);
  onCleanup(() => observer.disconnect());
}, { flush: 'post' });
</script>

<template>
  <div v-if="diskTypes.length || !mobile" ref="toolbar" class="result-toolbar">
    <div class="disk-tabs" role="group" aria-label="网盘分类">
      <div ref="tabRow" class="tab-row">
        <button v-for="type in diskTypes" :key="type" :aria-pressed="activeDisk === type" @click="activeDisk = type">
          {{ getDiskTypeName(type) }} ({{ mergedResults[type].length }})
        </button>
      </div>
    </div>
    <div v-if="!mobile" class="summary" :class="{ compact }">
      <div ref="fullSummary" class="summary-text">
        <span>搜索结果：<strong>{{ total.toLocaleString() }} 条</strong></span>
        <span>网盘类型：<strong>{{ diskTypes.length }} 个</strong></span>
        <span v-if="searchTime != null">用时：<strong>{{ searchTime }}ms</strong></span>
      </div>
      <div v-if="compact" class="summary-icons" aria-hidden="true">
        <span title="搜索结果">
          <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6"/></svg>
          {{ total.toLocaleString() }}
        </span>
        <span title="网盘类型">
          <svg viewBox="0 0 24 24"><path d="M6 19a5 5 0 0 1-1-9.9A7 7 0 0 1 18.7 10 4.5 4.5 0 0 1 18 19Z"/></svg>
          {{ diskTypes.length }}
        </span>
        <span v-if="searchTime != null" title="用时">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 8v4m6-6 2-2"/></svg>
          {{ searchTime }}ms
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.result-toolbar {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 42px;
  padding: 0 1rem 0 0.5rem;
  margin-bottom: 8px;
  border: 1px solid #e1e5ea;
  border-radius: 8px;
  background: white;
}
.disk-tabs {
  display: flex;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.disk-tabs::-webkit-scrollbar { display: none; }
.tab-row { display: flex; width: max-content; flex: none; }
.disk-tabs button {
  flex: none;
  height: 40px;
  padding-inline: 14px;
  white-space: nowrap;
  font-size: 14px;
  color: #424b59;
}
.disk-tabs button:hover { color: #2563eb; }
.disk-tabs button:focus-visible { outline-offset: -3px; }
.disk-tabs button[aria-pressed=true] {
  color: #345e96;
  font-weight: 600;
  box-shadow: inset 0 -2px currentColor;
}
.summary {
  position: relative;
  flex: none;
  white-space: nowrap;
  color: #57606e;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.summary strong { font-weight: 600; color: #1e293b; }
.summary-text span + span::before { content: '·'; margin-inline: 8px; }
.summary-text { width: max-content; }
.compact .summary-text {
  position: absolute;
  right: 0;
  clip-path: inset(50%);
  pointer-events: none;
}
.summary-icons { display: flex; gap: 8px; }
.summary-icons span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 6px;
  background: #f3f5f8;
  color: #1e293b;
  font-weight: 600;
  line-height: 20px;
}
.summary-icons svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: #57606e;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (max-width: 768px) {
  .result-toolbar {
    min-height: 0;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: inset 0 -1px #e1e4e9;
  }
  .disk-tabs button {
    height: 32px;
    padding-inline: clamp(7px, 2.9vw, 12px);
    font-size: 12px;
    font-weight: 500;
  }
  .disk-tabs button[aria-pressed=true] {
    background: #f0f5fd;
    color: #3666a7;
    border-radius: 8px 8px 0 0;
    box-shadow: inset 0 -2px #557ed1;
  }
}
</style>

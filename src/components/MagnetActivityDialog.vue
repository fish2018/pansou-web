<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { MagnetActivity, MergedResultItem } from '@/types';
import { activityLabel, hasActiveNodes, trackerReportLabel } from '@/utils/magnetActivity';

defineProps<{ item: MergedResultItem; activity?: MagnetActivity; pending: boolean; expired: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const time = (ms: number) => new Date(ms).toLocaleTimeString('zh-CN', { hour12: false });
onMounted(() => dialog.value?.showModal());
function close() {
  dialog.value?.close();
  emit('close');
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-labelledby="magnet-title" @cancel.prevent="close" @click.self="close">
      <div class="panel">
        <h3 id="magnet-title">磁力活跃度</h3>
        <p class="name">{{ item.note || item.source }}</p>
        <div role="status">
          <p v-if="pending">检测中…</p>
          <template v-else>
            <strong>
              <span v-if="expired && hasActiveNodes(activity)">上次 · </span>
              <span v-if="activity?.status === 'seeded' && activity.grade">{{ activity.grade }} 级 · </span>
              {{ activityLabel(activity, false) }}
              <span v-if="activity?.status === 'seeded' && activity.leechers"> · {{ activity.leechers }} 未完成</span>
            </strong>
            <p v-if="activity?.consulted">
              {{ activity.reports }}/{{ activity.consulted }} 个 Tracker 返回统计
              <span v-if="activity.reported_by"> · 采用 {{ activity.reported_by }}</span>
              <span v-if="activity.observed_at"> · {{ time(activity.observed_at) }}</span>
            </p>
          </template>
        </div>
        <section v-if="!pending && activity?.tracker_reports?.length" aria-labelledby="tracker-reports-title">
          <h4 id="tracker-reports-title">各 Tracker 报告</h4>
          <ul class="tracker-reports">
            <li v-for="report in activity.tracker_reports" :key="report.id">
              <span>{{ report.operator }} · {{ report.transport.toUpperCase() }} <span class="tracker-source">{{ report.embedded ? '链接自带' : '公共池' }}</span></span>
              <span class="tracker-count">{{ trackerReportLabel(report) }}</span>
            </li>
          </ul>
        </section>
        <p class="hint">做种数会变化，统计仅供参考。</p>
        <button type="button" autofocus @click="close">关闭</button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog { margin: auto; padding: 0; border: 0; border-radius: 1rem; width: min(30rem, 92vw); color: #1f2937; box-shadow: 0 16px 64px #0f172a30; }
dialog::backdrop { background: rgb(15 23 42 / 44%); }
.panel { display: flex; flex-direction: column; gap: 1rem; padding: clamp(1rem, 4vw, 1.5rem); max-height: 88dvh; overflow-y: auto; font-size: .9375rem; line-height: 1.6; }
h3 { font-size: 1.125rem; font-weight: 700; }
h4 { font-size: .875rem; font-weight: 600; }
.tracker-reports { margin-top: .35rem; color: #475569; font-size: .8125rem; }
.tracker-reports li { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .125rem .5rem; padding: .3rem 0; border-top: 1px solid #e2e8f0; overflow-wrap: anywhere; }
.tracker-source { margin-inline-start: .25rem; color: #64748b; }
.tracker-count { font-variant-numeric: tabular-nums; }
p { color: #475569; overflow-wrap: anywhere; }
.name { color: #1e293b; font-weight: 500; }
.hint { font-size: .8125rem; color: #64748b; }
button { align-self: flex-end; padding: .5rem 1rem; border-radius: .5rem; background: #f1f5f9; min-height: 2.75rem; }
button:hover { background: #e2e8f0; }
button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
</style>

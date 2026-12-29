<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { MagnetActivity, MergedResultItem } from '@/types';
import { activityLabel, reasonLabel } from '@/utils/magnetActivity';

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
          <p v-if="pending">正在查询做种统计…</p>
          <p v-else-if="!activity">等待自动检测</p>
          <template v-else>
            <template v-if="activity.status === 'unknown'">
              <strong>{{ activityLabel(activity, false) }}</strong>
              <p>{{ reasonLabel(activity.reason) }}</p>
            </template>
            <template v-else>
              <strong>
                <span v-if="activity.grade">{{ activity.grade }} 级 · </span>
                {{ activity.seeders }} 做种 · {{ activity.leechers }} 未完成
              </strong>
              <p v-if="activity.conflict">部分 Tracker 报告有做种，其他报告为零。</p>
            </template>
            <p v-if="activity.consulted">
              {{ activity.reports }}/{{ activity.consulted }} 个 Tracker 返回统计
              <span v-if="activity.reported_by"> · {{ activity.reported_by }}</span>
              <span v-if="activity.observed_at"> · {{ time(activity.observed_at) }}</span>
            </p>
            <p v-if="expired">上次报告已过期，当前做种数待核实。</p>
            <p v-else-if="activity.expires_at">{{ activity.reports ? '缓存至' : '冷却至' }} {{ time(activity.expires_at) }}</p>
          </template>
        </div>
        <p class="hint">仅查询做种统计。节点数随时间变化，暂时查不到也可能仍有做种。</p>
        <button type="button" autofocus @click="close">关闭</button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog { margin: auto; padding: 0; border: 0; border-radius: 1rem; width: min(26rem, 92vw); color: #1f2937; box-shadow: 0 16px 64px #0f172a30; }
dialog::backdrop { background: rgb(15 23 42 / 44%); }
.panel { display: flex; flex-direction: column; gap: .75rem; padding: 1.25rem; max-height: 88dvh; overflow-y: auto; font-size: .875rem; line-height: 1.6; }
h3 { font-size: 1.05rem; font-weight: 600; }
p { color: #475569; overflow-wrap: anywhere; }
.name { color: #1e293b; font-weight: 500; }
.hint { font-size: .8125rem; color: #64748b; }
button { align-self: flex-end; padding: .5rem 1rem; border-radius: .5rem; background: #f1f5f9; min-height: 2.5rem; }
button:hover { background: #e2e8f0; }
button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
</style>

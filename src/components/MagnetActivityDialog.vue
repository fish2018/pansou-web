<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { magnetStatus, inspectMagnets } from '@/api';
import type { MagnetActivity, MagnetMode, MagnetRequest, MagnetStatus, MergedResultItem } from '@/types';
import { magnetKey, activityLabel, reasonLabel, routeLabel } from '@/utils/magnetActivity';

const props = defineProps<{ items: MergedResultItem[]; mode: MagnetMode; now: number }>();
const emit = defineEmits<{
  close: [];
  report: [updates: Map<string, MagnetActivity>];
}>();
const dialog = ref<HTMLDialogElement>();
const phase = ref<'reading' | 'ready' | 'checking' | 'done' | 'error'>('reading');
const rows = shallowRef<MagnetStatus[]>([]);
const controller = new AbortController();
const requests = props.items.map<MagnetRequest>(item => ({
  disk_type: 'magnet', url: item.url, source: item.source || '',
  password: item.password, magnet_activity: props.mode,
}));
const approved = computed(() => rows.value.flatMap(({ activity, activity_plan }, index) => {
  if (!activity_plan || (activity.expires_at && activity.expires_at > props.now)) return [];
  if (!activity_plan.revision || !activity_plan.targets?.length ||
    activity_plan.targets.length > 2 || !activity_plan.targets.every(t => t.operator && t.transport === 'https')) return [];
  return [{ index, request: { ...requests[index], activity_plan } }];
}));
const operators = computed(() => Array.from(new Set(approved.value.flatMap(({ request }) =>
  request.activity_plan.targets.map(t => t.operator)))).join('、'));
const isExpired = (a: MagnetActivity) => !!a.expires_at && a.expires_at <= props.now;
const time = (ms: number) => new Date(ms).toLocaleTimeString('zh-CN', { hour12: false });

function apply(statuses: MagnetStatus[]) {
  rows.value = statuses;
  const updates = new Map<string, MagnetActivity>();
  statuses.forEach(({ activity }, index) => {
    updates.set(magnetKey(props.items[index]), activity);
  });
  if (updates.size) emit('report', updates);
}

onMounted(async () => {
  dialog.value?.showModal();
  try {
    const results = await magnetStatus(requests, controller.signal);
    if (controller.signal.aborted) return;
    if (results?.length !== requests.length || results.some(r => !r.activity)) throw new Error();
    const routes = new Set(results.flatMap(r => r.activity_plan ? [r.activity_plan.route] : []));
    if (routes.size > 1 || [...routes].some(route => !routeLabel(route))) throw new Error();
    apply(results);
    phase.value = 'ready';
  } catch {
    if (!controller.signal.aborted) phase.value = 'error';
  }
});

async function confirm() {
  if (phase.value !== 'ready' || !approved.value.length) return;
  const batch = approved.value;
  phase.value = 'checking';
  try {
    const results = await inspectMagnets(batch.map(b => b.request), controller.signal);
    if (controller.signal.aborted) return;
    if (results?.length !== batch.length || results.some((r, i) => !r.activity || r.disk_type !== 'magnet' || r.url !== batch[i].request.url)) {
      throw new Error();
    }
    const next = rows.value.slice();
    results.forEach((r, i) => {
      next[batch[i].index] = { status: r.validity?.status ?? 'unknown', activity: r.activity! };
    });
    apply(next);
    phase.value = 'done';
  } catch {
    if (!controller.signal.aborted) phase.value = 'error';
  }
}

function close() {
  controller.abort();
  dialog.value?.close();
  emit('close');
}
onUnmounted(() => controller.abort());
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" aria-labelledby="magnet-title" @cancel.prevent="close" @click.self="close">
      <div class="panel">
        <h3 id="magnet-title">磁力活跃度<span v-if="items.length > 1"> · {{ items.length }} 条</span></h3>
        <div role="status">
          <p v-if="phase === 'reading'">正在读取缓存和查询范围…</p>
          <p v-else-if="phase === 'error'">未能获取结果，请关闭后重试。</p>
          <p v-else-if="phase === 'checking'">正在查询做种统计…</p>
          <p v-else-if="phase === 'done'">已更新查询结果</p>
        </div>
        <ol v-if="rows.length" aria-label="所选磁力链接">
          <li v-for="({ activity: a, activity_plan }, i) in rows" :key="i">
            <div class="heading">
              <span :title="items[i].note">{{ items[i].note || items[i].source || '磁力链接' }}</span>
              <strong v-if="isExpired(a)">已过期</strong>
              <strong v-else-if="a.status !== 'unknown'">{{ a.grade }} {{ activityLabel(a, false) }}</strong>
              <strong v-else>{{ activity_plan && !a.expires_at ? '待查' : '未知' }}</strong>
            </div>
            <template v-if="!isExpired(a)">
              <p v-if="a.status === 'unknown'">{{ reasonLabel(a.reason) }}</p>
              <template v-else>
                <p>{{ a.seeders }} 个完整做种节点 · {{ a.leechers }} 个未完成节点</p>
                <p>{{ a.reported_by }} · {{ a.reports }}/{{ a.consulted }} 份报告<span v-if="a.observed_at"> · {{ time(a.observed_at) }} 收到</span></p>
                <p v-if="a.conflict">不同 Tracker 对是否有做种报告不一，有效性未知。</p>
                <p v-else-if="a.partial">只收到部分报告。</p>
              </template>
              <p v-if="a.expires_at">{{ time(a.expires_at) }} 后可复查</p>
              <p v-if="a.budget_limited && a.status !== 'unknown'">已达本次上限，部分查询未执行。</p>
            </template>
            <p v-if="activity_plan && phase === 'ready' && (!a.expires_at || isExpired(a)) && items.length > 1">
              {{ activity_plan.targets.map(t => t.id).join(' → ') }}
            </p>
          </li>
        </ol>
        <p v-if="phase === 'ready' && approved.length" class="notice">
          {{ routeLabel(approved[0].request.activity_plan.route) }} {{ operators }}（HTTPS）。
          {{ mode === 'public' ? '可能查询原链接未列出的公共 Tracker。' : '只查原链接列出的 Tracker。' }}
          对方可见同批资源哈希及出口 IP。
        </p>
        <p class="hint">只查计数，不下载文件或种子。报告有种不保证能下完，零节点也不代表失效。</p>
        <footer>
          <button type="button" autofocus @click="close">{{ phase === 'checking' ? '停止等待' : '关闭' }}</button>
          <button v-if="phase === 'ready' && approved.length" type="button" class="confirm" @click="confirm">
            确认查询 {{ approved.length }} 条
          </button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog { margin: auto; padding: 0; border: 0; border-radius: 1rem; width: min(28rem, 94vw); color: #1f2937; box-shadow: 0 16px 64px #0f172a30; }
dialog::backdrop { background: rgb(15 23 42 / 44%); }
.panel { display: flex; flex-direction: column; gap: .75rem; padding: 1.25rem; max-height: 88dvh; overflow-y: auto; font-size: .875rem; line-height: 1.55; }
h3 { font-size: 1.05rem; font-weight: 600; }
[role=status]:empty { display: none; }
ol { list-style: none; padding: 0; min-height: 4.5rem; overflow-y: auto; overscroll-behavior: contain; }
li { padding: .625rem 0; border-top: 1px solid #e5e7eb; }
.heading { display: flex; gap: .625rem; align-items: baseline; }
.heading span { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
strong { font-variant-numeric: tabular-nums; font-weight: 600; }
p { font-size: .8125rem; color: #475569; overflow-wrap: anywhere; }
.notice { padding: .75rem; background: #eff6ff; color: #1e40af; border-radius: .5rem; }
footer { display: flex; gap: .5rem; justify-content: flex-end; }
button { padding: .5rem .875rem; border-radius: .5rem; background: #f1f5f9; min-height: 2.5rem; }
.confirm { background: #1d4ed8; color: white; }
button:hover { filter: brightness(.95); }
button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
</style>

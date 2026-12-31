<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { mediaGroups } from '@/utils/mediaTags';

const props = defineProps<{ counts: Record<string, number>; available: boolean }>();
const emit = defineEmits<{ layout: [] }>();
const selected = defineModel<string[]>('selected', { required: true });
const filters = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const expanded = ref(false);
const groups = computed(() => props.available ? mediaGroups.map(group => ({
  ...group,
  tags: group.tags.filter(tag => props.counts[tag] || selected.value.includes(tag)),
})).filter(group => group.tags.length) : []);
const shortcuts = computed(() => props.available
  ? groups.value.flatMap(group => group.tags)
  : selected.value);
const toggleLabel = computed(() => expanded.value ? '收起媒体筛选' : '展开媒体筛选');
watch([groups, selected], () => {
  if (!groups.value.length) expanded.value = false;
  emit('layout');
}, { flush: 'post' });

watch(expanded, (open, _, onCleanup) => {
  if (!open) return;

  const closeOnOutsideClick = ({ target }: MouseEvent) => {
    if (target instanceof Node && !filters.value?.contains(target)) expanded.value = false;
  };
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    expanded.value = false;
    trigger.value?.focus({ preventScroll: true });
  };

  document.addEventListener('click', closeOnOutsideClick, true);
  document.addEventListener('keydown', closeOnEscape);
  onCleanup(() => {
    document.removeEventListener('click', closeOnOutsideClick, true);
    document.removeEventListener('keydown', closeOnEscape);
  });
});

function toggle(tag: string) {
  selected.value = selected.value.includes(tag)
    ? selected.value.filter(value => value !== tag)
    : [...selected.value, tag];
}
</script>

<template>
  <section v-if="groups.length || selected.length" ref="filters" class="media-filters" aria-label="媒体筛选">
    <div class="toolbar">
      <button ref="trigger" type="button" class="trigger" :disabled="!groups.length" :aria-label="toggleLabel" :title="toggleLabel"
        :aria-expanded="expanded" aria-controls="media-options" @click="expanded = !expanded">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 5h18M6 10h12M9 15h6" />
          <path :d="expanded ? 'm9 22 3-3 3 3' : 'm9 19 3 3 3-3'" />
        </svg>
      </button>
      <div class="quick" role="group" aria-label="媒体标签">
        <button v-for="tag in shortcuts" :key="tag" type="button" class="chip" :aria-pressed="selected.includes(tag)" @click="toggle(tag)">
          {{ tag }} <small>{{ counts[tag] ?? 0 }}</small>
        </button>
      </div>
    </div>
    <p v-if="!available" class="hint">本批结果暂无媒体标签，筛选已暂停。</p>
    <Transition name="slide-down">
      <div v-show="expanded" id="media-options">
        <p class="settings">同组任选 (OR) · 跨组交集 (AND)</p>
        <div class="groups">
          <div v-for="group in groups" :key="group.label" class="facet" role="group" :aria-label="group.label">
            <span class="name">{{ group.label }}</span>
            <div class="choices">
              <button v-for="tag in group.tags" :key="tag" type="button" class="chip"
                :aria-pressed="selected.includes(tag)" @click="toggle(tag)">
                {{ tag }} <small>{{ counts[tag] ?? 0 }}</small>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.media-filters { position: relative; background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 10px;
  margin-bottom: 8px; color: #334155; font-size: 14px; min-width: 0; }
.toolbar, .trigger, .quick, .facet, .choices, .chip { display: flex; align-items: center; gap: 8px; }
.toolbar { --chip-height: 32px; align-items: flex-start; }
button { cursor: pointer; white-space: nowrap; }
button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.trigger, .quick .chip { height: var(--chip-height); }
.trigger { flex: 0 0 var(--chip-height); margin-top: 4px; border: 0; padding: 0; justify-content: center; border-radius: 8px; color: #475569; background: #f1f5f9; }
.trigger:disabled { cursor: default; opacity: 0.5; }
.trigger:enabled:hover, .trigger[aria-expanded=true] { color: #1d4ed8; background: #dbeafe; }
svg { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; }
.quick { flex: 1; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; padding: 4px; min-width: 0; }
.quick::-webkit-scrollbar { display: none; }
.chip { flex: none; gap: 6px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; color: #334155;
  min-height: 32px; padding: 4px 10px; font-size: 13px; font-weight: 500; }
.chip small { font-size: 12px; font-variant-numeric: tabular-nums; color: #64748b; }
.chip[aria-pressed=false]:hover { border-color: #93b4f7; }
.chip[aria-pressed=true] { background: #cfe2ff; }
#media-options {
  position: absolute;
  top: calc(100% + 0.5rem);
  inset-inline: -1px;
  z-index: 20;
  max-height: min(52dvh, calc(100dvh - 12rem - var(--mobile-footer-height, 0px)));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.75rem;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}
.slide-down-leave-active { pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .slide-down-enter-active, .slide-down-leave-active { transition: opacity 0.16s ease, transform 0.16s ease; }
  .slide-down-enter-from, .slide-down-leave-to { opacity: 0; transform: translateY(-6px); }
}
.settings, .hint { color: #64748b; font-size: 13px; }
.hint { padding: 10px 0; }
.settings { text-align: right; margin-bottom: 0.5rem; }
.groups { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 350px),1fr)); gap: 12px 24px;
  padding: 4px; }
.facet { align-items: flex-start; }
.name { flex: 0 0 72px; line-height: 32px; font-size: 13px; color: #526178; }
.choices { min-width: 0; flex-wrap: wrap; }
@media (max-width: 768px) {
  .media-filters { padding: 0; margin: 0; border: 0; background: transparent; }
  .toolbar { --chip-height: 32px; }
  .trigger { flex-basis: 34px; margin: 0; background: #e3ebfb; color: #365e9d; }
  .trigger[aria-expanded=true] { background: #d0dffc; }
  .quick { padding: 0; }
  .quick .chip {
    min-height: 32px;
    padding: 0 9px;
    gap: 3px;
    border-color: #d1d5dc;
    color: #1f2937;
    font-size: 12px;
    border-radius: 7px;
  }
  .quick .chip[aria-pressed=false] { background: transparent; }
  .quick .chip small::before { content: '· '; }
  .quick .chip:focus-visible { outline-offset: -2px; }
  .chip { min-height: 36px; padding: 4px 8px; }
  #media-options { inset-inline: 0; padding: 0.5rem; }
  .settings { font-size: 12px; }
  .groups { gap: 8px; }
  .name { line-height: 36px; }
}
</style>

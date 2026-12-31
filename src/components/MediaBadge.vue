<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ tag: string }>();
const kind = computed(() => types.get(props.tag) ?? 'other');
</script>

<script lang="ts">
import { mediaGroups } from '@/utils/mediaTags';
const styles: Record<string, string> = {
  分辨率: 'quality', 帧率: 'speed', 动态范围: 'light', 杜比视界: 'light', 臻彩: 'light',
  音频规格: 'audio', 配音: 'audio', 字幕语种: 'caption', 字幕形式: 'caption',
};
const types = new Map(mediaGroups.flatMap(group =>
  group.tags.map(tag => [tag, styles[group.label] ?? 'other'] as const)));
const icons: Record<string, string> = {
  quality: 'M3 5h18v12H3z M8 20h8',
  speed: 'M4 18a9 9 0 1 1 16 0 M12 14l5-6 M11 15h2',
  light: 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z',
  audio: 'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q5 6 0 12',
  caption: 'M2 5h20v14H2z M6 11h3m3 0h6 M6 15h7m3 0h2',
};
</script>

<template>
  <li :class="kind">
    <svg v-if="icons[kind]" viewBox="0 0 24 24" aria-hidden="true">
      <path :d="icons[kind]" />
    </svg>
    {{ tag }}
  </li>
</template>

<style scoped>
li { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 5px;
  font-size: 12px; line-height: 17px; font-weight: 600; color: #475569; background: #f1f5f9; }
svg { width: 14px; height: 14px; stroke: currentColor; fill: none; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.quality { color: #1d4ed8; background: #eaf2ff; }
.speed, .light { color: #6d38b4; background: #f3edff; }
.audio { color: #087264; background: #e5f7f3; }
.caption { color: #92500b; background: #fff4db; }
</style>

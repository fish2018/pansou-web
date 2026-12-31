import type { MergedResults } from '@/types';

export const mediaGroups = [
  { label: '分辨率', tags: ['8K', '4K', '1080p', '1080i', '720p'] },
  { label: '发布来源', tags: ['BluRay', 'WEB-DL', 'WEBRip'] },
  { label: '发布形态', tags: ['原盘', 'REMUX'] },
  { label: '动态范围', tags: ['SDR', 'HDR', 'HDR10', 'HDR10+', 'HLG', 'HDR Vivid'] },
  { label: '杜比视界', tags: ['DV', 'DV P5', 'DV P7', 'DV P8', 'DV P8.1'] },
  { label: '臻彩', tags: ['臻彩', '臻彩MAX', '臻彩MAX+'] },
  { label: '编码', tags: ['AVC', 'HEVC', 'AV1'] },
  { label: '帧率', tags: ['59.94fps', '60fps', '120fps'] },
  { label: '音频规格', tags: ['Atmos', 'TrueHD', 'DTS-HD MA', 'DTS:X', 'AAC', 'AC-3', 'E-AC-3'] },
  { label: '配音', tags: ['国语', '粤语', '双音轨'] },
  { label: '字幕语种', tags: ['中字', '简中', '繁中'] },
  { label: '字幕形式', tags: ['内封', '外挂', '硬字幕', '特效字幕'] },
  { label: '剪辑版本', tags: ['导演剪辑版', '未删减'] },
  { label: '范围和进度', tags: ['合集', '多版本', '全集', '完结', '更新'] },
];

const parents = new Map<string, readonly string[]>([
  ['DV P5', ['DV']], ['DV P7', ['DV']], ['DV P8', ['DV']], ['DV P8.1', ['DV', 'DV P8']],
  ['臻彩MAX', ['臻彩']], ['臻彩MAX+', ['臻彩']], ['简中', ['中字']], ['繁中', ['中字']],
]);
const knownTags = new Set(mediaGroups.flatMap(group => group.tags));

const containsTag = (tags: readonly string[], wanted: string) =>
  tags.some(tag => tag === wanted || parents.get(tag)?.includes(wanted));

export function countMediaTags(results: MergedResults) {
  const counts: Record<string, number> = Object.create(null);
  for (const items of Object.values(results)) {
    for (const item of items) {
      const tags = item.tags ?? [];
      if (tags.length) {
        const candidates = new Set<string>();
        for (const tag of tags) {
          if (!knownTags.has(tag)) continue;
          candidates.add(tag);
          for (const parent of parents.get(tag) ?? []) candidates.add(parent);
        }
        for (const tag of candidates) {
          counts[tag] = (counts[tag] ?? 0) + 1;
        }
      }
    }
  }
  return counts;
}

export function filterMediaTags(results: MergedResults, selected: readonly string[]) {
  const active = mediaGroups.map(group => group.tags.filter(tag => selected.includes(tag)))
    .filter(wanted => wanted.length);
  if (!active.length) return results;
  const visible: MergedResults = {};
  for (const [kind, items] of Object.entries(results)) {
    const kept = items.filter(item => active.every(wanted =>
      wanted.some(tag => containsTag(item.tags ?? [], tag))));
    if (kept.length) visible[kind] = kept;
  }
  return visible;
}

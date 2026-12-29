import type { ActivityPlan, MagnetActivity, MergedResultItem } from '@/types';

export const magnetKey = (item: MergedResultItem) =>
  JSON.stringify([item.source, item.url, item.password || '']);

export function fresh(activity: MagnetActivity | undefined, now: number) {
  return activity?.expires_at && activity.expires_at > now ? activity : undefined;
}

const shortReasons: Record<string, string> = {
  missing_key: '无记录', timeout: '查询超时', rate_limited: '暂时限流', budget_limited: '稍后再查',
  invalid_magnet: '格式异常', invalid_response: '响应异常', tracker_unavailable: '连接失败',
  stale_response: '报告过期', not_authorized: '检测受限', search_expired: '需重新搜索', no_approved_tracker: '无匹配站点',
  no_search_record: '缺少检测信息',
  unsupported_version: '版本不支持', request_failed: '检测失败', policy_changed: '需重新搜索',
  route_unavailable: '出口不可用', disabled: '检测已关闭',
};

function formatCount(n: number, compact: boolean) {
  return compact && n >= 10000 ? Math.floor(n / 10000) + '万+' : String(n);
}

export function activityLabel(activity?: MagnetActivity, compact = true) {
  if (!activity || activity.reason === 'not_checked') return '待检测';
  if (activity.conflict) return formatCount(activity.seeders ?? 0, compact) + ' 做种 · 有分歧';
  if (activity.status === 'peers_only') return '0 做种 · ' + formatCount(activity.leechers ?? 0, compact) + ' 未完成';
  if (activity.status === 'none_reported') return '0 做种 · 0 未完成';
  if (activity.status !== 'seeded' || !activity.seeders) return shortReasons[activity.reason || ''] || '未知';
  return formatCount(activity.seeders, compact) + ' 做种';
}

function rank(a?: MagnetActivity) {
  if (a?.conflict) return 1;
  if (a?.status === 'seeded' && a.seeders) return 0;
  if (a?.status === 'peers_only') return 2;
  // Keep zeroes and unobserved rows stable so reordering cannot scan the whole list.
  return 3;
}

export function rankedMagnets(items: MergedResultItem[], get: (item: MergedResultItem) => MagnetActivity | undefined) {
  // Compute once per item. Native sort is stable, including exact ties and all unqueried rows.
  return items.map(item => {
    const a = get(item);
    return { item, group: rank(a), count: a?.status === 'peers_only' ? a.leechers ?? 0 : a?.seeders ?? 0 };
  }).sort((a, b) => a.group - b.group || b.count - a.count).map(row => row.item);
}

export function visibleMagnets(
  container: HTMLElement, items: MergedResultItem[], height: number,
  include: (item: MergedResultItem) => boolean = () => true,
) {
  const bounds = container.getBoundingClientRect();
  const top = Math.max(bounds.top, 0);
  const bottom = Math.min(bounds.bottom, height);
  const selected: MergedResultItem[] = [];
  for (const row of container.querySelectorAll<HTMLElement>('[data-visible-index]')) {
    const item = items[Number(row.dataset.visibleIndex)];
    if (!item?.activity || !include(item)) continue;
    const rect = row.getBoundingClientRect();
    if (rect.top >= bottom) break;
    if (rect.height > 0 && Math.min(bottom, rect.bottom) > Math.max(top, rect.top)) {
      selected.push(item);
      if (selected.length === 20) break;
    }
  }
  return selected;
}

export function routeLabel(route: ActivityPlan['route']) {
  if (route === 'direct-v4') return '服务器直连';
  if (route === 'socks5-v4') return '服务器经 SOCKS5 代理连接';
  return undefined;
}

const reasons: Record<string, string> = {
  not_checked: '进入可见区域后自动检测', disabled: '当前服务未启用磁力检测',
  search_expired: '搜索记录已过期，请重新搜索',
  no_search_record: '搜索结果缺少检测信息，请重新搜索',
  not_authorized: '来源或磁力参数超出本站检测范围', invalid_magnet: '无法识别这条磁力链接',
  unsupported_version: '暂不支持纯 v2 磁力', no_approved_tracker: '链接中没有本站支持的 Tracker',
  policy_changed: '查询范围已变化，请重新搜索', route_unavailable: '当前网络出口不支持查询',
  request_failed: '检测请求失败，可稍后重新搜索',
  timeout: '查询超时', invalid_response: '无法读取报告', stale_response: '报告已过期',
  missing_key: '所查 Tracker 没有返回该资源的节点统计，做种数未知', rate_limited: '查询过于频繁，请稍后再试',
  tracker_unavailable: '暂时无法联系 Tracker', budget_limited: '已达本次查询上限',
};
export const reasonLabel = (code?: string) => reasons[code || ''] || '暂时无法确认活跃度';

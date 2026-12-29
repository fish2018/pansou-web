import type { ActivityPlan, MagnetActivity, MergedResultItem } from '@/types';

export const magnetKey = (item: MergedResultItem) =>
  JSON.stringify([item.source, item.url, item.password || '']);

export function fresh(activity: MagnetActivity | undefined, now: number) {
  return activity?.expires_at && activity.expires_at > now ? activity : undefined;
}

export function activityLabel(activity?: MagnetActivity, compact = true) {
  if (!activity || activity.reason === 'not_checked') return '查活跃度';
  if (activity.conflict) return '报告不一';
  if (activity.status === 'peers_only') return '仅未完成';
  if (activity.status === 'none_reported') return '暂无节点';
  if (activity.status !== 'seeded' || !activity.seeders) return '未知';
  const n = activity.seeders;
  const count = compact && n >= 10000 ? Math.floor(n / 10000) + '万+' : String(n);
  return count + ' 做种';
}

function rank(a?: MagnetActivity) {
  if (a?.conflict) return 1;
  if (a?.status === 'seeded' && a.seeders) return 0;
  if (a?.status === 'peers_only') return 2;
  if (a?.status === 'none_reported') return 4;
  return 3;
}

export function rankedMagnets(items: MergedResultItem[], get: (item: MergedResultItem) => MagnetActivity | undefined) {
  // Compute once per item. Native sort is stable, including exact ties and all unqueried rows.
  return items.map(item => {
    const a = get(item);
    return { item, group: rank(a), count: a?.status === 'peers_only' ? a.leechers ?? 0 : a?.seeders ?? 0 };
  }).sort((a, b) => a.group - b.group || b.count - a.count).map(row => row.item);
}

export function visibleMagnets(container: HTMLElement, items: MergedResultItem[], height: number) {
  const bounds = container.getBoundingClientRect();
  const top = Math.max(bounds.top, 0);
  const bottom = Math.min(bounds.bottom, height);
  const selected: MergedResultItem[] = [];
  for (const row of container.querySelectorAll<HTMLElement>('[data-visible-index]')) {
    const item = items[Number(row.dataset.visibleIndex)];
    if (!item?.activity) continue;
    const rect = row.getBoundingClientRect();
    if (rect.top >= bottom) break;
    if (rect.height > 0 && Math.min(bottom, rect.bottom) - Math.max(top, rect.top) >= rect.height * 0.35) {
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
  not_checked: '还没有查询记录', disabled: '当前服务未启用磁力检测',
  not_authorized: '该链接暂不可查，请重新搜索后再试', invalid_magnet: '无法识别这条磁力链接',
  unsupported_version: '暂不支持纯 v2 磁力', no_approved_tracker: '链接中没有本站支持的 Tracker',
  policy_changed: '查询范围已变化，请重新打开确认', route_unavailable: '当前网络出口不支持查询',
  timeout: '查询超时', invalid_response: '无法读取报告', stale_response: '报告已过期',
  missing_key: 'Tracker 未返回这条记录', rate_limited: '查询过于频繁，请稍后再试',
  tracker_unavailable: '暂时无法联系 Tracker', budget_limited: '已达本次查询上限',
};
export const reasonLabel = (code?: string) => reasons[code || ''] || '暂时无法确认活跃度';

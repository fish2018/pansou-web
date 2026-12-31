import type { ActivityPlan, MagnetActivity, MagnetTrackerReport, MergedResultItem } from '@/types';

export const magnetKey = (item: MergedResultItem) =>
  JSON.stringify([item.source, item.url, item.password || '']);

export function fresh(activity: MagnetActivity | undefined, now: number) {
  return activity?.expires_at && activity.expires_at > now ? activity : undefined;
}

function formatCount(n: number, compact: boolean) {
  return compact && n >= 10000 ? Math.floor(n / 10000) + '万+' : String(n);
}

export function magnetCheckDue(activity: MagnetActivity | undefined, now: number) {
  if (!activity) return true;
  if (activity.retry_at !== undefined) return activity.retry_at <= now;
  return activity.reason === 'not_checked';
}

export function activityLabel(activity?: MagnetActivity, compact = true) {
  if (activity?.status === 'seeded' && activity.seeders) {
    return formatCount(activity.seeders, compact) + ' 做种';
  }
  if (activity?.status === 'peers_only' && activity.leechers) {
    return formatCount(activity.leechers, compact) + ' 未完成';
  }
  return !activity || activity.reason === 'not_checked' ? '待检测' : '未知';
}

export function hasActiveNodes(activity?: MagnetActivity) {
  return activity?.status === 'seeded' || activity?.status === 'peers_only';
}

export function trackerReportLabel(report: MagnetTrackerReport) {
  if (report.seeders !== undefined && report.leechers !== undefined) {
    return report.seeders + ' 做种 · ' + report.leechers + ' 未完成';
  }
  return '未取得统计';
}

function rank(a?: MagnetActivity) {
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

export function supportsMagnetRoute(route: ActivityPlan['route']) {
  return route === 'direct-v4' || route === 'socks5-v4';
}

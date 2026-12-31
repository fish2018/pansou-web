import type {
  DetectionSettings,
  LinkCheckItem,
  LinkCheckResult,
  LinkHealthRecord,
  LinkHealthState,
  MergedResultItem,
  MergedResults,
} from '@/types';

export const DETECTION_SETTINGS_STORAGE_KEY = 'pansou_detection_settings';
export const LINK_HEALTH_CACHE_STORAGE_KEY = 'pansou_link_health_cache_v6';

export const supportedDetectionDiskTypes: ReadonlySet<string> = new Set([
  'baidu',
  'quark',
  'aliyun',
  'uc',
  'guangya',
  'tianyi',
  '123',
  'xunlei',
  '115',
  'mobile',
]);

const DEFAULT_DETECTION_SETTINGS: DetectionSettings = {
  enabled: true,
};

const CACHE_LIMIT = 300;

export type LinkHealthCacheMap = Record<string, LinkHealthRecord>;

export const getDefaultDetectionSettings = (): DetectionSettings => ({
  ...DEFAULT_DETECTION_SETTINGS,
});

export const loadDetectionSettings = (): DetectionSettings => {
  try {
    const saved = localStorage.getItem(DETECTION_SETTINGS_STORAGE_KEY);
    if (!saved) return getDefaultDetectionSettings();

    const parsed = JSON.parse(saved);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : DEFAULT_DETECTION_SETTINGS.enabled,
    };
  } catch {
    return getDefaultDetectionSettings();
  }
};

export const persistDetectionSettings = (settings: DetectionSettings) => {
  localStorage.setItem(DETECTION_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
};

// 提取码验证逻辑更新后，按网盘重新检测旧记录。
const checkScopes = new Map([
  ['aliyun', 'aliyun/share-password'],
  ['tianyi', 'tianyi/access-code'],
]);

export const buildHealthCacheKey = (diskType: string, url: string, password = '') => {
  const scope = checkScopes.get(diskType) ?? diskType;
  return JSON.stringify([scope, url.trim(), password]);
};

const hasExtractionCode = (diskType: string, item: MergedResultItem) => {
  if (item.password?.trim()) return true;
  if (!item.url.includes('?') && !item.url.includes('#')) return false;
  let url: URL;
  try {
    url = new URL(item.url);
  } catch {
    return false;
  }
  // 天翼的 code 是分享 ID。
  if (diskType === '115' && /[#?&]password=[^&#]+/.test(url.hash)) return true;
  for (const [name, value] of url.searchParams) {
    if (!value.trim()) continue;
    if (name === 'code' && diskType !== 'tianyi') return true;
    if (['pwd', 'password', 'passcode', 'accessCode', 'pass_code'].includes(name)) return true;
  }
  return false;
};

export const resolveLinkHealth = (
  diskType: string,
  item: MergedResultItem,
  cached: LinkHealthRecord | undefined,
  now: number,
): LinkHealthRecord | null => {
  const validity = item.validity;
  if (validity && validity.status !== 'unknown' && (validity.expires_at ?? 0) > now
    && (validity.checked_at ?? 0) >= (cached?.checked_at ?? 0)) {
    return buildHealthRecord(validity.status === 'valid' ? 'ok' : 'bad', validity);
  }
  if (!cached || cached.expires_at <= now) return null;
  if (cached.state !== 'locked' || !hasExtractionCode(diskType, item)) return cached;

  // 已带码但未通过验证时，保留错误原因，避免误报缺码或链接失效。
  const summary = cached.summary?.trim();
  return {
    ...cached,
    state: 'uncertain',
    summary: !summary || /^(需要|请输入)(提取码|访问码|密码)$/.test(summary)
      ? '已提供提取码，未能确认是否有效'
      : summary,
  };
};

const getStateTtl = (state: LinkHealthState) => {
  switch (state) {
    case 'ok':
      return 24 * 60 * 60 * 1000;
    case 'bad':
      return 6 * 60 * 60 * 1000;
    case 'locked':
      return 12 * 60 * 60 * 1000;
    case 'unsupported':
      return 24 * 60 * 60 * 1000;
    case 'uncertain':
      return 60 * 60 * 1000;
    default:
      return 0;
  }
};

export const buildHealthRecord = (
  state: LinkHealthState,
  options?: {
    summary?: string;
    normalized_url?: string;
    checked_at?: number;
    expires_at?: number;
    validity?: LinkHealthRecord['validity'];
  }
): LinkHealthRecord => {
  const checkedAt = options?.checked_at ?? Date.now();
  const expiresAt = options?.expires_at ?? checkedAt + getStateTtl(state);

  return {
    state,
    summary: options?.summary,
    checked_at: checkedAt,
    expires_at: expiresAt,
    normalized_url: options?.normalized_url,
    validity: options?.validity,
  };
};

export function buildInspectionRecord(
  item: LinkCheckItem,
  result: LinkCheckResult | undefined,
  serverTime: number,
  now = Date.now(),
): LinkHealthRecord {
  if (result && result.url === item.url && result.disk_type === item.disk_type
    && result.state !== 'pending' && result.state !== 'idle') {
    // 保留 checked_at 与搜索结果比较新旧，只把剩余有效期换算到本地时钟。
    // HTTP Date 只有秒精度。缺失时仅对本次新检测使用完整有效期。
    const fallbackTime = result.cache_hit ? now : result.checked_at;
    const reference = Number.isFinite(serverTime) ? serverTime : fallbackTime;
    const offset = now - Math.max(reference, result.checked_at);
    const expires_at = result.expires_at + offset;
    if (Number.isFinite(expires_at) && expires_at > now) {
      const state = result.validity?.status === 'unknown' && result.state === 'bad' ? 'uncertain' : result.state;
      const validity = result.validity?.expires_at === undefined ? result.validity : {
        ...result.validity,
        expires_at: result.validity.expires_at + offset,
      };
      return buildHealthRecord(state, { ...result, expires_at, validity });
    }
  }
  return buildHealthRecord('uncertain', {
    summary: '未收到有效的检测结果',
    checked_at: now,
    expires_at: now + 5 * 60 * 1000,
  });
}

export const loadLinkHealthCache = (): LinkHealthCacheMap => {
  try {
    const raw = localStorage.getItem(LINK_HEALTH_CACHE_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw) as LinkHealthCacheMap;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
};

export const persistLinkHealthCache = (cache: LinkHealthCacheMap) => {
  const entries = Object.entries(cache)
    .sort((a, b) => (b[1]?.checked_at ?? 0) - (a[1]?.checked_at ?? 0))
    .slice(0, CACHE_LIMIT);

  try {
    localStorage.setItem(LINK_HEALTH_CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch (error) {
    console.warn('无法保存链接检测缓存:', error);
  }
};

export const pruneExpiredHealthCache = (cache: LinkHealthCacheMap) => {
  const now = Date.now();
  const next: LinkHealthCacheMap = {};

  Object.entries(cache).forEach(([key, value]) => {
    if (value && value.expires_at > now) {
      next[key] = value;
    }
  });

  return next;
};

export const filterInvalidLinks = (results: MergedResults, cache: LinkHealthCacheMap, now: number) => {
  const visible: MergedResults = {};
  let nextExpiry = Infinity;
  for (const [diskType, items] of Object.entries(results)) {
    const links = items.filter((item) => {
      const record = cache[buildHealthCacheKey(diskType, item.url, item.password)];
      const checked = record?.validity;
      const supplied = item.validity;
      const latest = checked && record.expires_at > now && record.checked_at > (supplied?.checked_at ?? -1)
        ? checked
        : supplied;
      const expiresAt = latest?.expires_at ?? 0;
      if (latest?.status !== 'invalid' || expiresAt <= now) return true;
      nextExpiry = Math.min(nextExpiry, expiresAt);
      return false;
    });
    if (links.length) visible[diskType] = links;
  }
  return { visible, nextExpiry };
};

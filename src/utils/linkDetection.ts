import type {
  DetectionSettings,
  LinkHealthRecord,
  LinkHealthState,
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
  enabled: false,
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
      enabled: parsed?.enabled === true,
    };
  } catch {
    return getDefaultDetectionSettings();
  }
};

export const persistDetectionSettings = (settings: DetectionSettings) => {
  localStorage.setItem(DETECTION_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
};

export const buildHealthCacheKey = (diskType: string, url: string, password = '') => {
  return JSON.stringify([diskType, url.trim(), password]);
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

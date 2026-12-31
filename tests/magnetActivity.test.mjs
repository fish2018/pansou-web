import assert from 'node:assert/strict';
import test from 'node:test';
import { getDefaultDetectionSettings, loadDetectionSettings, persistDetectionSettings } from '../src/utils/linkDetection.ts';
import { activityLabel, fresh, hasActiveNodes, magnetCheckDue, magnetKey, rankedMagnets, supportsMagnetRoute, trackerReportLabel, visibleMagnets } from '../src/utils/magnetActivity.ts';

const seeded = seeders => ({ status: 'seeded', seeders });
const peers = leechers => ({ status: 'peers_only', seeders: 0, leechers });
const empty = { status: 'none_reported', seeders: 0, leechers: 0 };
const pending = { status: 'unknown', reason: 'not_checked' };

test('shared link detection defaults on and respects a saved switch', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) },
  });
  try {
    assert.equal(loadDetectionSettings().enabled, true);
    persistDetectionSettings({ enabled: false });
    assert.equal(loadDetectionSettings().enabled, false);
    persistDetectionSettings(getDefaultDetectionSettings());
    assert.equal(loadDetectionSettings().enabled, true);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('active order preserves original order for ties and keeps unobserved and zero rows stable', () => {
  const items = [empty, pending, seeded(8), seeded(90, true), peers(5), seeded(50),
    seeded(8), undefined, peers(10), { status: 'unknown', reason: 'timeout' }, seeded(1)]
    .map((activity, id) => ({ id, activity }));
  const original = items.slice();
  assert.deepEqual(rankedMagnets(items, item => item.activity).map(item => item.id),
    [3, 5, 2, 6, 10, 8, 4, 0, 1, 7, 9]);
  assert.deepEqual(items, original);
});

test('expired counts disappear at the deadline and cannot affect sorting', () => {
  const old = { ...seeded(12), expires_at: 100 };
  const recent = { ...seeded(1), expires_at: 101 };
  assert.equal(fresh(old, 99), old);
  assert.equal(fresh(old, 100), undefined);
  assert.equal(fresh(seeded(1), 100), undefined);
  assert.deepEqual(rankedMagnets([old, recent], a => fresh(a, 100)), [recent, old]);
});

test('badges stay compact and any positive Tracker report is usable', () => {
  assert.equal(activityLabel(seeded(12345)), '1万+ 做种');
  assert.equal(activityLabel(seeded(12345), false), '12345 做种');
  assert.equal(activityLabel(seeded(51)), '51 做种');
  assert.equal(activityLabel(peers(90)), '90 未完成');
  assert.equal(activityLabel(empty), '未知');
  assert.equal(activityLabel(pending), '待检测');
  assert.equal(activityLabel(), '待检测');
  for (const reason of [undefined, 'timeout', 'missing_key', 'rate_limited', 'budget_limited',
    'invalid_response', 'stale_response', 'tracker_unavailable', 'invalid_magnet', 'not_authorized',
    'search_expired', 'no_approved_tracker', 'no_search_record', 'unsupported_version',
    'request_failed', 'policy_changed', 'route_unavailable', 'disabled']) {
    assert.equal(activityLabel({ status: 'unknown', reason }), '未知');
  }
  assert.equal(hasActiveNodes(seeded(1)), true);
  assert.equal(hasActiveNodes(peers(1)), true);
  assert.equal(hasActiveNodes(empty), false);
});

test('local reports require the same source, original URL and password', () => {
  const item = { source: 'plugin:dygang', url: 'magnet:?xt=urn:btih:' + '0'.repeat(40) };
  const keys = [item, { ...item, source: 'plugin:5266ys' }, { ...item, password: 'a' },
    { ...item, url: item.url + '&dn=a' }].map(magnetKey);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(keys[0], magnetKey({ ...item, password: '' }));
});

test('batch selection intersects list and viewport, includes partially visible rows and caps eligible rows at 20', () => {
  const items = Array.from({ length: 100 }, (_, index) => ({ index, activity: index === 61 ? undefined : pending }));
  const rows = items.map(({ index }) => {
    const top = 100 + (index - 60) * 100;
    return { dataset: { visibleIndex: String(index) }, getBoundingClientRect: () => ({ top, bottom: top + 100, height: 100 }) };
  });
  let top = 165;
  let bottom = 3000;
  const container = { getBoundingClientRect: () => ({ top, bottom }), querySelectorAll: () => rows };
  const selected = height => visibleMagnets(container, items, height).map(item => item.index);
  assert.deepEqual(selected(435), [60, 62, 63]);
  const unseen = visibleMagnets(container, items, 435, item => item.index !== 62);
  assert.deepEqual(unseen.map(item => item.index), [60, 63]);
  top++;
  assert.deepEqual(selected(434), [60, 62, 63]);
  bottom = 334;
  assert.deepEqual(selected(1000), [60, 62]);
  top = 200;
  bottom = 300;
  assert.deepEqual(selected(1000), []);
  bottom = 3000;
  assert.deepEqual(selected(4000), Array.from({ length: 20 }, (_, i) => i + 62));
});

test('automatic checks recognize proxy and direct routes, with no login prompt for ineligible links', () => {
  assert.equal(supportsMagnetRoute('socks5-v4'), true);
  assert.equal(supportsMagnetRoute('direct-v4'), true);
  assert.equal(supportsMagnetRoute('unrecognized'), false);
});


test('Tracker details keep counts and use a single message for unavailable statistics', () => {
  assert.equal(trackerReportLabel({ seeders: 811, leechers: 190 }), '811 做种 · 190 未完成');
  assert.equal(trackerReportLabel({ seeders: 0, leechers: 0 }), '0 做种 · 0 未完成');
  assert.equal(trackerReportLabel({ reason: 'missing_key' }), '未取得统计');
  assert.equal(trackerReportLabel({ reason: 'rate_limited' }), '未取得统计');
});


test('continuation runs while zero or timeout reports are still cached', () => {
  const candidates = [empty, peers(8), ...['timeout', 'missing_key', 'rate_limited'].map(reason => ({ status: 'unknown', reason }))];
  for (const entry of candidates) {
    const next = { ...entry, retry_at: 200, expires_at: 500 };
    assert.equal(magnetCheckDue(next, 199), false);
    assert.equal(magnetCheckDue(next, 200), true);
    assert.equal(fresh(next, 200), next);
    assert.equal(magnetCheckDue(entry, 200), false);
  }
  assert.equal(magnetCheckDue(pending, 200), true);
  assert.equal(magnetCheckDue(seeded(8), 200), false);
});

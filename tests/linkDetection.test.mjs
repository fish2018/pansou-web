import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHealthCacheKey, buildInspectionRecord, filterInvalidLinks, resolveLinkHealth,
} from '../src/utils/linkDetection.ts';

const minute = 60_000;
const serverTime = Date.UTC(2026, 11, 31, 12, 37, 22);
const item = { disk_type: '115', url: 'https://115cdn.com/s/test?password=abcd&amp;#', password: 'abcd' };
const result = {
  ...item, state: 'uncertain', summary: '链接已过期', cache_hit: false,
  checked_at: serverTime, expires_at: serverTime + 30 * minute, validity: { status: 'unknown' },
};

test('fresh checks remain reusable for their TTL with either direction of clock skew', () => {
  for (const now of [serverTime + 114 * minute, serverTime - 114 * minute]) {
    for (const date of [serverTime, NaN]) {
      const record = buildInspectionRecord(item, result, date, now);
      assert.equal(record.summary, result.summary);
      assert.equal(resolveLinkHealth('115', item, record, now + 30 * minute - 1)?.state, 'uncertain');
      assert.equal(resolveLinkHealth('115', item, record, now + 30 * minute), null);
    }
  }
});

test('cached invalid checks hide links only for the remaining lifetime', () => {
  const now = serverTime + 114 * minute;
  const times = { checked_at: serverTime - 355 * minute, expires_at: serverTime + 5 * minute };
  const bad = { ...result, ...times, state: 'bad', cache_hit: true, validity: { ...times, status: 'invalid' } };
  const record = buildInspectionRecord(item, bad, serverTime, now);
  const cache = { [buildHealthCacheKey('115', item.url, item.password)]: record };
  const results = { '115': [item] };
  assert.equal(record.expires_at, now + 5 * minute);
  assert.deepEqual(filterInvalidLinks(results, cache, now), { visible: {}, nextExpiry: now + 5 * minute });
  assert.deepEqual(filterInvalidLinks(results, cache, now + 5 * minute).visible, results);
});

test('a cache hit without a Date header cannot restart a full lifetime', () => {
  const cached = { ...result, cache_hit: true };
  const record = buildInspectionRecord(item, cached, NaN, serverTime + 25 * minute);
  assert.equal(record.expires_at, result.expires_at);
  const stale = buildInspectionRecord(item, cached, NaN, serverTime + 114 * minute);
  assert.equal(stale.state, 'uncertain');
  assert.equal(stale.expires_at, serverTime + 119 * minute);
});

test('missing, mismatched and stale results cannot trigger an immediate retry or hide a link', () => {
  for (const response of [undefined, { ...result, url: 'other' }, { ...result, disk_type: 'uc' },
    { ...result, state: 'pending' }, { ...result, state: 'idle' }, { ...result, state: 'bad', expires_at: serverTime }]) {
    const record = buildInspectionRecord(item, response, serverTime, serverTime);
    assert.equal(resolveLinkHealth('115', item, record, serverTime)?.state, 'uncertain');
    assert.equal(record.validity, undefined);
    assert.equal(resolveLinkHealth('115', item, record, serverTime + 5 * minute), null);
  }
});

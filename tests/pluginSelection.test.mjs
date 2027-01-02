import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePluginSelection } from '../src/utils/pluginSelection.ts';

test('fresh installs and retired-only lists follow the currently registered sources', () => {
  const active = ['first', 'second'];
  assert.deepEqual(resolvePluginSelection(active, null), active);
  assert.deepEqual(resolvePluginSelection(active, ['retired']), active);
  assert.deepEqual(resolvePluginSelection([], ['retired']), []);
});

test('explicit choices survive a plugin list change', () => {
  const active = ['first', 'second'];
  assert.deepEqual(resolvePluginSelection(active, ['retired', 'second']), ['second']);
  assert.deepEqual(resolvePluginSelection(active, []), []);
});

test('the former imjiaozi selection follows quarkres only after the backend merges them', () => {
  const active = ['kkv', 'quarkres', 'xkykmovie'];
  assert.deepEqual(resolvePluginSelection(active, ['imjiaozi']), ['quarkres']);
  assert.deepEqual(resolvePluginSelection(active, ['imjiaozi', 'kkv']), ['kkv', 'quarkres']);
  assert.deepEqual(resolvePluginSelection(active, ['quarkres', 'imjiaozi']), ['quarkres']);
  assert.deepEqual(resolvePluginSelection([...active, 'imjiaozi'], ['imjiaozi']), ['imjiaozi']);
});

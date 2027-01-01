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

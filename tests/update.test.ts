import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNewer } from '../src/version.ts';

test('only a higher version number counts as newer', () => {
  assert.ok(isNewer('v0.3.0', '0.2.4'));
  assert.ok(isNewer('v0.2.10', '0.2.9'));
  assert.ok(isNewer('v1.0.0', '0.9.9-dev.47'));
  assert.ok(!isNewer('v0.2.4', '0.2.4'));
  assert.ok(!isNewer('v0.2.4', '0.2.4-dev.47'));
  assert.ok(!isNewer('v0.2.3', '0.2.4'));
  assert.ok(!isNewer('', '0.2.4'));
  assert.ok(!isNewer('latest', '0.2.4'));
});

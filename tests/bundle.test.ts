import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleFor, sharedPayments, splitPrice, undoTarget, withBundle } from '../src/bundle.ts';

const poster = { type: 'Poster', size: 3, price: 90000 };
const item = (payments: string[]) => ({ name: 'x', price: 1, cost: 0, color: '', payments });
const sale = (bundleId?: string, payment = 'Cash') => ({ product: 'A', price: 1, cost: 0, payment, timestamp: new Date(), ...(bundleId && { bundleId }) });

test('shares sum to the bundle price', () => {
  assert.deepEqual(splitPrice(90000, 3), [30000, 30000, 30000]);
  assert.deepEqual(splitPrice(100000, 3), [33334, 33333, 33333]);
  assert.deepEqual(splitPrice(10.5, 4), [2.63, 2.63, 2.62, 2.62]);
});

test('one bundle per type, any case; an unusable one is removed', () => {
  assert.equal(bundleFor([poster], 'poster')?.size, 3);
  assert.deepEqual(withBundle([poster], 'POSTER', 1, 5), []);
  assert.deepEqual(withBundle([poster], 'Poster', 2, 50000), [{ type: 'Poster', size: 2, price: 50000 }]);
});

test('only methods every pick accepts', () => {
  assert.deepEqual(sharedPayments([item(['Cash', 'QRIS']), item(['QRIS'])]), ['QRIS']);
  assert.deepEqual(sharedPayments([item(['Cash']), item(['QRIS'])]), []);
});

test('undo takes a single sale before a bundle', () => {
  const single = sale();
  const bundled = sale('b');
  assert.equal(undoTarget([single, bundled], 'A', 'Cash'), single);
  assert.equal(undoTarget([bundled], 'A', 'Cash'), bundled);
  assert.equal(undoTarget([bundled], 'A', 'QRIS'), undefined);
});

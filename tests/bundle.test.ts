import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundlesOf, isBundle, sharedPayments, splitPrice, stockLeft, undoTarget } from '../src/bundle.ts';

const item = (payments: string[]) => ({ name: 'x', price: 1, cost: 0, color: '', payments });
const sale = (bundleId?: string, payment = 'Cash') => ({ product: 'A', price: 1, cost: 0, payment, timestamp: new Date(), ...(bundleId && { bundleId }) });

test('shares sum to the bundle price', () => {
  assert.deepEqual(splitPrice(90000, 3), [30000, 30000, 30000]);
  assert.deepEqual(splitPrice(100000, 3), [33334, 33333, 33333]);
  assert.deepEqual(splitPrice(10.5, 4), [2.63, 2.63, 2.62, 2.62]);
  assert.deepEqual(splitPrice(10, 3, true), [3.34, 3.33, 3.33]);
});

test('a bundle needs 2+ whole items and a price above 0', () => {
  assert.equal(isBundle(3, 90000), true);
  assert.equal(isBundle(1, 5), false);
  assert.equal(isBundle(2.5, 5), false);
  assert.equal(isBundle(2, 0), false);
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

test('a pick fits the stock; a product with no stock number never runs out', () => {
  const counted = { ...item([]), id: 'a', stock: 2 };
  assert.equal(stockLeft([], counted), true);
  assert.equal(stockLeft([counted], counted), true);
  assert.equal(stockLeft([counted, counted], counted), false);
  assert.equal(stockLeft([], { ...counted, stock: 0 }), false);
  assert.equal(stockLeft([], { ...counted, stock: -1 }), false);
  const uncounted = { ...item([]), id: 'b' };
  assert.equal(stockLeft([uncounted, uncounted, uncounted], uncounted), true);
});

test('one old bundle reads as a list; a saved list wins', () => {
  const old = { size: 3, price: 90000 };
  assert.deepEqual(bundlesOf({ bundle: old }), [old]);
  assert.deepEqual(bundlesOf({ bundles: [], bundle: old }), []);
  assert.deepEqual(bundlesOf(undefined), []);
});

// Report maths. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProductBreakdown, buildReportRows, marginPercent, roundedShares, totals } from '../src/reports.ts';
import type { Category, Product, SaleRecord } from '../src/types.ts';

const sale = (product: string, price: number, cost: number): SaleRecord => ({ product, price, cost, payment: 'Cash', timestamp: '2026-10-25T03:00:00.000Z' });
const poster: Product = { id: 'a', name: 'Poster', price: 50000, cost: 10000, color: '#111111' };

test('totals add up revenue and profit; no sales is zero', () => {
  assert.deepEqual(totals([sale('Poster', 50000, 10000), sale('Poster', 40000, 10000)]), { revenue: 90000, profit: 70000 });
  assert.deepEqual(totals([]), { revenue: 0, profit: 0 });
});

test('margin of no revenue is 0, not a division by zero', () => {
  assert.equal(marginPercent(0, 0), 0);
  assert.equal(marginPercent(200, 50), 25);
});

test('the breakdown keeps products that sold but left the list, so it matches revenue', () => {
  const rows = buildProductBreakdown([sale('Poster', 50000, 10000), sale('Old sticker', 5000, 1000)], [poster], () => '#222222');
  assert.deepEqual(rows.map((row) => [row.name, row.color, row.count, row.revenue, row.profit]), [
    ['Poster', '#111111', 1, 50000, 40000],
    ['Old sticker', '#222222', 1, 5000, 4000],
  ]);
  assert.equal(rows.reduce((sum, row) => sum + row.revenue, 0), 55000);
});

test('rounded shares always total 100', () => {
  assert.deepEqual(roundedShares([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(roundedShares([990, 10]), [99, 1]);
  assert.equal(roundedShares([125, 125, 125, 625]).reduce((a, b) => a + b), 100);
  assert.deepEqual(roundedShares([0, 7]), [0, 100]);
});

test('rounded shares of nothing are all 0', () => {
  assert.deepEqual(roundedShares([0, 0]), [0, 0]);
  assert.deepEqual(roundedShares([]), []);
});

test('report rows: a Stock category is one row with its variants; its bundle sales are a separate row; Simple products stay single', () => {
  const stock: Category = { name: 'Poster', counting: 'stock', pricing: 'product' };
  const simple: Category = { name: 'General', counting: 'simple', pricing: 'product' };
  const a: Product = { id: 'a', name: 'Poster Nangong 1', type: 'Poster', price: 50000, cost: 0, color: '#aa0000' };
  const b: Product = { id: 'b', name: 'Poster Blanc 2', type: 'Poster', price: 50000, cost: 0, color: '#bb0000' };
  const mug: Product = { id: 'm', name: 'Mug', price: 9000, cost: 4000, color: '#00aa00' };
  const inBundle = (name: string, price: number): SaleRecord => ({ ...sale(name, price, 0), bundleId: 'x1' });
  const sales = [sale(a.name, 50000, 0), sale(a.name, 50000, 0), sale(b.name, 50000, 0), inBundle(a.name, 40000), inBundle(b.name, 40000), sale('Mug', 9000, 4000)];
  const rows = buildReportRows(sales, [a, b, mug], () => '', [stock, simple], (c) => `${c} bundles`);
  assert.deepEqual(rows.map((r) => [r.name, r.count, r.revenue]), [['Poster', 3, 150000], ['Poster bundles', 1, 80000], ['Mug', 1, 9000]]);
  assert.deepEqual(rows[0].items?.map((r) => [r.name, r.count]), [['Poster Nangong 1', 2], ['Poster Blanc 2', 1]]);
});

test('report rows: bundle sales stay a bundle row after the category stops counting stock', () => {
  const now: Category = { name: 'Poster', counting: 'simple', pricing: 'product' };
  const a: Product = { id: 'a', name: 'Poster A', type: 'Poster', price: 50000, cost: 0, color: '#aa0000' };
  const rows = buildReportRows([{ ...sale(a.name, 40000, 0), bundleId: 'x1' }], [a], () => '', [now], (c) => `${c} bundles`);
  assert.deepEqual(rows.map((r) => r.name), ['Poster bundles']);
});

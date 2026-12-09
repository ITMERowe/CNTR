import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importProducts, parseBackup } from '../src/backup.ts';
import { groupTiles, planGroup, variantLabel } from '../src/groups.ts';
import { changeStock, productTypes, soldOut, tilePlace } from '../src/stock.ts';
import type { Product } from '../src/types.ts';

const product = (over: Partial<Product>): Product => ({ id: over.name, name: 'x', price: 1, cost: 0, color: '#000000', ...over });
const shared = { color: '#000000', payments: ['Cash'], type: 'Poster', stock: true };

test('a sale and an undo change stock in every copy, never below 0', () => {
  const a = [product({ name: 'A', stock: 1 })];
  const b = [product({ name: 'A', stock: 1 })];
  assert.equal(changeStock([a, b], 'A', -1), true);
  assert.deepEqual([a[0].stock, b[0].stock], [0, 0]);
  assert.equal(soldOut(a[0]), true);
  changeStock([a, b], 'A', -1);
  assert.equal(a[0].stock, 0);
  changeStock([a, b], 'A', 1);
  assert.equal(b[0].stock, 1);
});

test('a Simple mode product has no stock and is never sold out', () => {
  const a = [product({ name: 'A' })];
  assert.equal(changeStock([a], 'A', -1), false);
  assert.equal(a[0].stock, undefined);
  assert.equal(soldOut(a[0]), false);
});

test('a group is its type and its name', () => {
  const poster = planGroup('Miku', [{ variant: 'A4', price: 1, cost: 0, stock: 3 }], shared, [], []);
  assert.ok(poster.ok);
  assert.equal(poster.save[0].name, 'Poster Miku A4');
  assert.equal(poster.save[0].stock, 3);
  assert.equal(variantLabel(poster.save[0]), 'A4');
  const keychain = planGroup('Miku', [{ variant: 'Acrylic', price: 1, cost: 0 }], { ...shared, type: 'Keychain' }, [], poster.save);
  assert.ok(keychain.ok);
  assert.equal(groupTiles([...poster.save, ...keychain.save]).length, 2);
  const again = planGroup('miku', [{ variant: 'A3', price: 1, cost: 0 }], shared, [], poster.save);
  assert.equal(again.ok, false);
});

test('types in counter order; a drag moves a tile among its own type only', () => {
  const list = [product({ name: 'p1', type: 'Poster' }), product({ name: 'k1', type: 'Keychain' }), product({ name: 'p2', type: 'Poster' })];
  assert.deepEqual(productTypes(list), ['Poster', 'Keychain']);
  assert.deepEqual(tilePlace(groupTiles(list), 'p2', 0), ['p2', 'k1', 'p1']);
});

test('backup keeps the stock list and refuses a bad stock number', () => {
  const file = (stock: unknown) => JSON.stringify({ app: 'CNTR', format: 1, data: { cntrStockProducts: [{ name: 'A', price: 1, cost: 0, color: '#000000', type: 'Poster', stock }] } });
  const good = parseBackup(file(4));
  assert.ok(good.ok);
  assert.ok(good.values.has('cntrStockProducts'));
  assert.equal(parseBackup(file(-1)).ok, false);
  assert.equal(parseBackup(file('4')).ok, false);
});

test('import adds only new names into the one list and never reuses an id', () => {
  const json = (list: Product[]) => JSON.stringify(list);
  const mine = product({ id: '1', name: 'Mug', price: 5 });
  const stored = new Map([['cntrProducts', json([mine])], ['cntrProductHistory', json([mine])], ['cntrCategories', JSON.stringify([{ name: 'General', counting: 'simple', pricing: 'product' }])]]);
  const file = new Map([
    ['cntrProducts', json([product({ id: '9', name: 'mug', price: 99 }), product({ id: '1', name: 'Pin' })])],
    ['cntrProductHistory', json([product({ id: '2', name: 'Old' })])],
    ['cntrStockProductHistory', json([product({ id: '3', name: 'Poster Miku', type: 'Poster', stock: 2 })])],
  ]);
  const { changes, added, categories } = importProducts(stored, file, () => 'new');
  const read = (key: string) => JSON.parse(changes.get(key)!) as Product[];
  assert.deepEqual([added, categories], [3, 1]);
  assert.deepEqual(read('cntrProducts').map((p) => [p.name, p.price, p.id]), [['Mug', 5, '1'], ['Pin', 1, 'new']]);
  assert.deepEqual(read('cntrProductHistory').map((p) => [p.name, p.stock]), [['Mug', undefined], ['Pin', undefined], ['Old', undefined], ['Poster Miku', 2]]);
  assert.equal(changes.has('cntrStockProducts'), false);
});

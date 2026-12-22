import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCategoryPrice, categoryOf, GENERAL, inCategory, intoCategory, intoDefault, isStock, migrateToCategories, moveBlocked, placedName, renameCategory, repairCategories, shortName, withCategory } from '../src/categories.ts';
import { categoryUpdate, loadedCategories, updateBlocked } from '../src/migrate.ts';
import type { Category, Product } from '../src/types.ts';

const p = (over: Partial<Product>): Product => ({ id: over.name, price: 1, cost: 0, color: '#000000', name: 'x', ...over });
const empty = { products: [], history: [], stockProducts: [], stockHistory: [], bundles: [] };

test('update: stock types, bundle and simple products become categories', () => {
  const stockProducts = [p({ name: 'Poster Miku A4', type: 'Poster', price: 35000, stock: 3 }), p({ name: 'Poster Miku A3', type: 'Poster', price: 50000, stock: 0 }), p({ name: 'Keychain Rin', type: 'Keychain', stock: 5 })];
  const out = migrateToCategories({ ...empty, products: [p({ name: 'Mug', price: 20000 })], stockProducts, stockHistory: [stockProducts[0]], history: [p({ name: 'Old' })], bundles: [{ type: 'poster', size: 3, price: 90000 }] });
  assert.deepEqual(out.categories, [
    { name: 'Poster', counting: 'stock', pricing: 'product', bundle: { size: 3, price: 90000 } },
    { name: 'Keychain', counting: 'stock', pricing: 'product' },
    { name: GENERAL, counting: 'simple', pricing: 'product' },
  ]);
  assert.deepEqual(out.products.map((x) => [x.name, x.price, x.stock]), [['Mug', 20000, undefined], ['Poster Miku A4', 35000, 3], ['Poster Miku A3', 50000, 0], ['Keychain Rin', 1, 5]]);
  assert.deepEqual(out.history.map((x) => x.name), ['Old', 'Poster Miku A4']);
  assert.deepEqual(out.renamed, []);
});

test('update: a stock product with no type gets General (stock), name unchanged', () => {
  const out = migrateToCategories({ ...empty, stockProducts: [p({ name: 'Sticker', stock: 2 })] });
  assert.equal(out.products[0].type, 'General (stock)');
  assert.equal(out.products[0].name, 'Sticker');
  assert.deepEqual(out.categories, [{ name: 'General (stock)', counting: 'stock', pricing: 'product' }]);
});

test('update: a clashing simple name gets 2, then 3', () => {
  const out = migrateToCategories({ ...empty, products: [p({ id: 's', name: 'mug' }), p({ id: 't', name: 'Mug 2' })], stockProducts: [p({ name: 'Mug', stock: 1 }), p({ name: 'MUG 2', stock: 1 })] });
  assert.deepEqual(out.renamed, [{ from: 'mug', to: 'mug 3' }, { from: 'Mug 2', to: 'Mug 2 2' }]);
  assert.equal(out.products.length, 4);
});

test('update: merged output goes through unchanged', () => {
  const first = migrateToCategories({ ...empty, products: [p({ name: 'Mug' })], history: [p({ name: 'Old' })], stockProducts: [p({ name: 'Poster A', type: 'Poster', stock: 1 })], stockHistory: [p({ name: 'Poster B', type: 'Poster', stock: 1 })] });
  const again = migrateToCategories({ ...empty, products: first.products, history: first.history });
  assert.deepEqual(again.products, first.products);
  assert.deepEqual(again.history, first.history);
  assert.deepEqual(again.renamed, []);
  assert.deepEqual(again.categories.map((c) => [c.name, c.counting]).sort(), first.categories.map((c) => [c.name, c.counting]).sort());
});

test('category rules', () => {
  const cats: Category[] = [{ name: 'Poster', counting: 'stock', pricing: 'category', price: 10 }, { name: GENERAL, counting: 'simple', pricing: 'product' }];
  assert.equal(categoryOf(cats, p({ type: 'poster' }))?.name, 'Poster');
  assert.equal(categoryOf(cats, p({}))?.name, GENERAL);
  assert.equal(isStock(cats, p({ type: 'POSTER' })), true);
  assert.equal(isStock(cats, p({})), false);
  assert.deepEqual(applyCategoryPrice([p({ type: 'Poster', price: 1 }), p({ price: 2 })], cats[0]).map((x) => x.price), [10, 2]);
  assert.deepEqual(renameCategory([p({ name: 'Poster Miku A4', type: 'Poster' }), p({ name: 'Mug' })], 'Poster', 'Print').map((x) => [x.name, x.type]), [['Print Miku A4', 'Print'], ['Mug', undefined]]);
  assert.deepEqual(moveBlocked([p({ name: 'Poster Miku', type: 'Poster' }), p({ name: 'Print Miku', type: 'Print' })], 'Poster', 'Print'), ['Print Miku']);
  assert.equal(withCategory(cats, { name: 'poster', counting: 'simple', pricing: 'product' }), cats);
  assert.equal(withCategory(cats, { name: 'Print', counting: 'stock', pricing: 'product' }, 'Poster')[0].name, 'Print');
  assert.equal(withCategory(cats, { name: 'New', counting: 'simple', pricing: 'product' }).length, 3);
  assert.deepEqual(repairCategories(cats, [p({ type: 'Ghost' })]).at(-1), { name: 'Ghost', counting: 'simple', pricing: 'product' });
});

test('update: live products with the same name all survive', () => {
  const a = p({ id: 'a', name: 'Mug', price: 5 });
  const b = p({ id: 'b', name: 'mug', price: 7 });
  const out = migrateToCategories({ ...empty, products: [a, b] });
  assert.deepEqual(out.products, [a, b]);
});

test('update: stock-list products make a Stock category even without a stock number; an orphan bundle is kept', () => {
  const out = migrateToCategories({ ...empty, stockProducts: [p({ name: 'Pin A', type: 'Pin' })], bundles: [{ type: 'Card', size: 2, price: 9 }] });
  assert.deepEqual(out.categories, [{ name: 'Pin', counting: 'stock', pricing: 'product' }, { name: 'Card', counting: 'stock', pricing: 'product', bundle: { size: 2, price: 9 } }]);
  const again = migrateToCategories({ ...empty, products: out.products });
  assert.equal(again.categories[0].counting, 'simple');
});

test('update: a stock product typed General does not turn the Simple General category into Stock', () => {
  const out = migrateToCategories({ ...empty, products: [p({ name: 'Mug' })], stockProducts: [p({ name: 'General Pin', type: 'General', stock: 1 })] });
  assert.deepEqual(out.categories.map((c) => [c.name, c.counting]), [['General (stock)', 'stock'], [GENERAL, 'simple']]);
  assert.equal(out.products[1].type, 'General (stock)');
  const alone = migrateToCategories({ ...empty, stockProducts: [p({ name: 'General Pin', type: 'General', stock: 1 })] });
  assert.deepEqual(alone.categories.map((c) => c.name), [GENERAL]);
});

test('stored update: an old-format map gets the three new keys; sales untouched; nothing when categories exist', () => {
  const sales = JSON.stringify([{ product: 'Mug', price: 1, cost: 0, payment: 'Cash', timestamp: '2026-12-01T00:00:00Z' }]);
  const stored = new Map([
    ['cntrProducts', JSON.stringify([p({ name: 'Mug', price: 20000 })])],
    ['cntrStockProducts', JSON.stringify([p({ name: 'Poster Rin', type: 'Poster', price: 35000, stock: 3 })])],
    ['cntrStockBundles', JSON.stringify([{ type: 'Poster', size: 3, price: 90000 }])],
    ['cntrSales', sales],
  ]);
  const out = (categoryUpdate(stored)?.values ?? null)!;
  assert.deepEqual([...out.keys()].sort(), ['cntrCategories', 'cntrProductHistory', 'cntrProducts']);
  assert.deepEqual(JSON.parse(out.get('cntrCategories')!), [
    { name: 'Poster', counting: 'stock', pricing: 'product', bundle: { size: 3, price: 90000 } },
    { name: GENERAL, counting: 'simple', pricing: 'product' },
  ]);
  assert.deepEqual(JSON.parse(out.get('cntrProducts')!).map((x: Product) => [x.name, x.price, x.stock]), [['Mug', 20000, undefined], ['Poster Rin', 35000, 3]]);
  assert.equal(stored.get('cntrSales'), sales);
  assert.equal((categoryUpdate(new Map([...stored, ['cntrCategories', '[]']]))?.values ?? null), null);
  assert.equal((categoryUpdate(new Map([['cntrSales', sales]]))?.values ?? null), null);
});

test('a damaged old list: no update, and the repaired categories are kept in memory only', () => {
  const stored = new Map([
    ['cntrProducts', JSON.stringify([p({ name: 'Mug' })])],
    ['cntrStockProducts', JSON.stringify([p({ name: 'Poster Rin', type: 'Poster', stock: 3 })])],
    ['cntrStockProductHistory', '{damaged'],
  ]);
  const before = new Map(stored);
  assert.equal((categoryUpdate(stored)?.values ?? null), null);
  const loaded = loadedCategories(stored, [p({ name: 'Mug' })]);
  assert.deepEqual(loaded.categories, [{ name: GENERAL, counting: 'simple', pricing: 'product' }]);
  assert.equal(loaded.save, false);
  assert.equal(stored.has('cntrCategories'), false);
  assert.deepEqual(stored, before);
  // Once stored, a repair is saved.
  assert.equal(loadedCategories(new Map([['cntrCategories', '[]']]), [p({ name: 'Mug' })]).save, true);
  assert.equal(loadedCategories(new Map([['cntrCategories', JSON.stringify([{ name: GENERAL, counting: 'simple', pricing: 'product' }])]]), [p({ name: 'Mug' })]).save, false);
});

test('fresh data gets General: in memory only while nothing is stored, saved once categories are stored', () => {
  const general = { name: GENERAL, counting: 'simple', pricing: 'product' };
  const fresh = loadedCategories(new Map(), []);
  assert.deepEqual(fresh.categories, [general]);
  assert.equal(fresh.save, false);
  const stored = loadedCategories(new Map([['cntrCategories', JSON.stringify([{ name: 'Poster', counting: 'stock', pricing: 'product' }])]]), []);
  assert.deepEqual(stored.categories.map((category) => category.name), ['Poster', GENERAL]);
  assert.equal(stored.save, true);
});

test('saving a category: a rename carries its products, then one price covers them; a move does the same', () => {
  const list = [p({ name: 'Poster Miku', type: 'Poster', price: 30000, stock: 2 }), p({ name: 'Badge Rin', type: 'Badge', price: 20000 }), p({ name: 'Mug', price: 9000 })];
  const print: Category = { name: 'Print', counting: 'stock', pricing: 'category', price: 35000 };
  assert.deepEqual(intoCategory(list, print, 'Poster').map((x) => [x.name, x.type, x.price, x.stock]), [['Print Miku', 'Print', 35000, 2], ['Badge Rin', 'Badge', 20000, undefined], ['Mug', undefined, 9000, undefined]]);
  // No rename: only the price.
  assert.deepEqual(intoCategory(list, { name: 'poster', counting: 'stock', pricing: 'product' }).map((x) => x.price), [30000, 20000, 9000]);
  // A delete moving Badge into Print.
  assert.deepEqual(intoCategory(list, print, 'Badge').map((x) => [x.name, x.price]), [['Poster Miku', 30000], ['Print Rin', 35000], ['Mug', 9000]]);
  assert.equal(list[0].name, 'Poster Miku'); // the input is not changed
  assert.ok(inCategory(list[2], GENERAL) && inCategory(list[0], 'poster') && !inCategory(list[0], GENERAL));
});

test('moving into General drops the type and the name prefix; clashes are checked on the bare names; the round trip comes back', () => {
  const list = [p({ id: 'a', name: 'Badge Miku', type: 'Badge', price: 20000, stock: 3 }), p({ id: 'b', name: 'Badge Rin', type: 'Badge', price: 20000, stock: 1 }), p({ id: 'c', name: 'Mug', price: 9000 })];
  const general: Category = { name: GENERAL, counting: 'simple', pricing: 'product' };
  const moved = intoCategory(list, general, 'Badge');
  assert.deepEqual(moved.map((x) => [x.id, x.name, 'type' in x, x.price, x.stock]), [['a', 'Miku', false, 20000, 3], ['b', 'Rin', false, 20000, 1], ['c', 'Mug', false, 9000, undefined]]);
  assert.deepEqual(moveBlocked([...list, p({ id: 'd', name: 'Miku' })], 'Badge', GENERAL), ['Miku']);
  assert.deepEqual(moveBlocked(list, 'Badge', GENERAL), []);
  // Out of General into a typed category: the prefix comes back.
  const back = intoCategory(moved, { name: 'Badge', counting: 'stock', pricing: 'product' }, GENERAL);
  assert.deepEqual(back.map((x) => [x.name, x.type, x.price, x.stock]), [['Badge Miku', 'Badge', 20000, 3], ['Badge Rin', 'Badge', 20000, 1], ['Badge Mug', 'Badge', 9000, undefined]]);
  // Saving General itself changes no name.
  assert.deepEqual(intoCategory(list, general).map((x) => x.name), ['Badge Miku', 'Badge Rin', 'Mug']);
});

test('update: live sales of a renamed Simple product follow it; the Stock product keeps its own', () => {
  const sale = (product: string, productId?: string) => ({ product, ...(productId && { productId }), price: 5, cost: 1, payment: 'Cash', timestamp: '2026-12-01T00:00:00.000Z' });
  const sales = [sale('Poster Art', 's1'), sale('Poster Art', 'k1'), sale('Poster Art')];
  const stored = new Map([
    ['cntrProducts', JSON.stringify([p({ id: 's1', name: 'Poster Art', price: 5 })])],
    ['cntrProductHistory', JSON.stringify([p({ id: 's1', name: 'Poster Art', price: 5 })])],
    ['cntrStockProducts', JSON.stringify([p({ id: 'k1', name: 'Poster Art', type: 'Poster', price: 9, stock: 4 })])],
    ['cntrSales', JSON.stringify(sales)],
    ['cntrEvents', '[]'],
  ]);
  const out = categoryUpdate(stored)!;
  assert.deepEqual(out.renamed, [{ from: 'Poster Art', to: 'Poster Art 2' }]);
  assert.deepEqual([...out.values.keys()].sort(), ['cntrCategories', 'cntrProductHistory', 'cntrProducts', 'cntrSales']);
  const after = JSON.parse(out.values.get('cntrSales')!);
  assert.deepEqual(after.map((x: { product: string }) => x.product), ['Poster Art 2', 'Poster Art', 'Poster Art']); // a sale without an id stays as it was
  assert.deepEqual(after.map((x: object) => ({ ...x, product: '' })), sales.map((x) => ({ ...x, product: '' })));
  const products = JSON.parse(out.values.get('cntrProducts')!) as Product[];
  assert.deepEqual(products.map((x) => [x.id, x.name, x.price, x.stock]), [['s1', 'Poster Art 2', 5, undefined], ['k1', 'Poster Art', 9, 4]]);
  // No rename: sales are not written.
  assert.equal(categoryUpdate(new Map([['cntrProducts', JSON.stringify([p({ name: 'Mug' })])], ['cntrSales', JSON.stringify(sales)]]))!.values.has('cntrSales'), false);
});

test('a damaged category list is never saved over', () => {
  const loaded = loadedCategories(new Map([['cntrCategories', '{damaged']]), [p({ name: 'Mug' })]);
  assert.equal(loaded.save, false);
  assert.equal(loadedCategories(new Map([['cntrCategories', '{"a":1}']]), [p({ name: 'Mug' })]).save, false);
});

test('the update is blocked only while categories are missing and an old list cannot be read', () => {
  assert.equal(updateBlocked(new Map([['cntrStockProducts', '[]']])), false);
  assert.equal(updateBlocked(new Map([['cntrStockProductHistory', '{damaged']])), true);
  assert.equal(updateBlocked(new Map([['cntrStockProductHistory', '{damaged'], ['cntrCategories', '[]']])), false);
  assert.equal(updateBlocked(new Map()), false);
});

// One name rule (placedName) for the product editor and category moves.
const reopenSave = (product: Product) => placedName(product, product.type || GENERAL, shortName(product));

test('names: an unchanged edit keeps name and type, whatever the shape', () => {
  // (a) a stock product the update typed General (stock) without a prefix
  assert.deepEqual(reopenSave(p({ name: 'Mug', type: 'General (stock)' })), { name: 'Mug', type: 'General (stock)' });
  // (c) a Stock category literally named General, its product typed General
  assert.deepEqual(reopenSave(p({ name: 'General Cup', type: 'General' })), { name: 'General Cup', type: 'General' });
  assert.deepEqual(reopenSave(p({ name: 'Poster Miku', type: 'Poster' })), { name: 'Poster Miku', type: 'Poster' });
  assert.deepEqual(reopenSave(p({ name: 'Mug' })), { name: 'Mug', type: undefined });
});

test('names: a move prefixes the bare name unless it already starts with the prefix', () => {
  // (b) General "Poster Art" moved into Poster stays "Poster Art", by a category move and by the editor, and a later save keeps it
  const [moved] = intoCategory([p({ name: 'Poster Art' })], { name: 'Poster', counting: 'stock', pricing: 'product' }, GENERAL);
  assert.deepEqual([moved.name, moved.type], ['Poster Art', 'Poster']);
  assert.deepEqual(placedName(p({ name: 'Poster Art' }), 'Poster', 'Poster Art'), { name: 'Poster Art', type: 'Poster' });
  assert.deepEqual(reopenSave(moved), { name: 'Poster Art', type: 'Poster' });
  assert.deepEqual(placedName(p({ name: 'Mug' }), 'Poster', 'Mug'), { name: 'Poster Mug', type: 'Poster' });
  assert.deepEqual(placedName(p({ name: 'Mug', type: 'General (stock)' }), 'Poster', 'Mug'), { name: 'Poster Mug', type: 'Poster' });
  assert.deepEqual(placedName(p({ name: 'Poster Miku', type: 'Poster' }), GENERAL, 'Miku'), { name: 'Miku', type: undefined });
  // A changed name in the same category follows the rule; a new product too.
  assert.deepEqual(placedName(p({ name: 'Mug', type: 'General (stock)' }), 'General (stock)', 'Cup'), { name: 'General (stock) Cup', type: 'General (stock)' });
  assert.deepEqual(placedName(null, 'Poster', 'Miku', 8), { name: 'Poster M', type: 'Poster' });
  // Saving a category without renaming it renames none of its products.
  assert.deepEqual(renameCategory([p({ name: 'Mug', type: 'General (stock)' })], 'General (stock)', 'General (stock)').map((x) => x.name), ['Mug']);
});

test('names: round trips come back the same', () => {
  const miku = p({ name: 'Poster Miku', type: 'Poster' });
  const there = renameCategory([miku], 'Poster', 'Print')[0];
  assert.deepEqual([there.name, there.type], ['Print Miku', 'Print']);
  const back = renameCategory([there], 'Print', 'Poster')[0];
  assert.deepEqual([back.name, back.type], ['Poster Miku', 'Poster']);
  // Editor: Poster to General and back.
  const general = placedName(miku, GENERAL, shortName(miku));
  assert.deepEqual(placedName({ ...miku, ...general }, 'Poster', shortName({ ...miku, ...general })), { name: 'Poster Miku', type: 'Poster' });
  // General to Poster and back.
  const mug = p({ name: 'Mug' });
  const poster = renameCategory([mug], GENERAL, 'Poster')[0];
  assert.deepEqual(renameCategory([poster], 'Poster', GENERAL)[0], mug);
});

test('rename: only names with the old prefix change, and renaming back restores them', () => {
  const list = [p({ id: 'a', name: 'Mug', type: 'General (stock)' }), p({ id: 'b', name: 'General (stock) Cup', type: 'General (stock)' }), p({ id: 'c', name: 'Pin' })];
  const merch = renameCategory(list, 'General (stock)', 'Merch');
  assert.deepEqual(merch.map((x) => [x.name, x.type]), [['Mug', 'Merch'], ['Merch Cup', 'Merch'], ['Pin', undefined]]);
  assert.deepEqual(moveBlocked(list, 'General (stock)', 'Merch'), []);
  assert.deepEqual(renameCategory(merch, 'Merch', 'General (stock)'), list);
  const poster = [p({ name: 'Poster Print Miku', type: 'Poster' })];
  assert.deepEqual(renameCategory(renameCategory(poster, 'Poster', 'Print'), 'Print', 'Poster'), poster);
});

test('a rename or move that would give two of its products one name is refused, with the names', () => {
  // The reported pair (the update's "Mug" and the editor's "General (stock) Mug"): a rename keeps both apart
  // ("Mug", "Merch Mug"), so it is allowed; a Delete-move would make both "Merch Mug", so it is refused.
  const pair = [p({ id: 'a', name: 'Mug', type: 'General (stock)' }), p({ id: 'b', name: 'General (stock) Mug', type: 'General (stock)' }), p({ id: 'c', name: 'Cup' })];
  assert.deepEqual(renameCategory(pair, 'General (stock)', 'Merch').map((x) => x.name), ['Mug', 'Merch Mug', 'Cup']);
  assert.deepEqual(moveBlocked(pair, 'General (stock)', 'Merch'), []);
  assert.deepEqual(moveBlocked(pair, 'General (stock)', 'Merch', true), ['Merch Mug']);
  assert.deepEqual(moveBlocked(pair, 'General (stock)', GENERAL, true), ['Mug']);
  // A rename into a prefix one product already carries: "Print Miku" (unprefixed in Poster) and "Poster Miku" both become "Print Miku".
  const clash = [p({ id: 'a', name: 'Print Miku', type: 'Poster' }), p({ id: 'b', name: 'Poster Miku', type: 'Poster' })];
  assert.deepEqual(moveBlocked(clash, 'Poster', 'Print'), ['Print Miku']);
  // Two moved products that already shared a name (older data) are not a new clash.
  assert.deepEqual(moveBlocked([p({ id: 'a', name: 'Poster Rin', type: 'Poster' }), p({ id: 'b', name: 'Poster Rin', type: 'Poster' })], 'Poster', 'Print'), []);
  // Normal rename and move still allowed.
  const ok = [p({ id: 'a', name: 'Poster Miku', type: 'Poster' }), p({ id: 'b', name: 'Poster Rin', type: 'Poster' }), p({ id: 'c', name: 'Badge Miku', type: 'Badge' })];
  assert.deepEqual(moveBlocked(ok, 'Poster', 'Print'), []);
  assert.deepEqual(moveBlocked(ok, 'Poster', 'Badge', true), ['Badge Miku']);
  assert.deepEqual(moveBlocked(ok, 'Poster', GENERAL, true), []);
});

test('names that differ only in case are never collapsed into one exact name', () => {
  const pair = [p({ id: 'a', name: 'Poster Miku', type: 'Poster' }), p({ id: 'b', name: 'POSTER Miku', type: 'Poster' })];
  assert.deepEqual(moveBlocked(pair, 'Poster', 'POSTER'), ['POSTER Miku']);
  const lower = [p({ id: 'a', name: 'poster miku', type: 'poster' }), p({ id: 'b', name: 'Poster miku', type: 'Poster' })];
  assert.deepEqual(moveBlocked(lower, 'Poster', GENERAL, true), ['miku']);
  // Both carry the prefix (in any case), so a rename to Print would make both "Print Miku": refused too.
  assert.deepEqual(moveBlocked(pair, 'Poster', 'Print'), ['Print Miku']);
  // Two identical exact names (older data) are not a new clash.
  assert.deepEqual(moveBlocked([pair[0], { ...pair[0], id: 'c' }], 'Poster', 'POSTER'), []);
});

test('rename: a legacy type in another case still swaps the prefix', () => {
  assert.deepEqual(renameCategory([p({ name: 'Poster Miku', type: 'poster' })], 'Poster', 'Print').map((x) => [x.name, x.type]), [['Print Miku', 'Print']]);
});

test('the default category can be renamed: its products keep name and type, and it is still found and kept after a reload', () => {
  const mug = p({ name: 'Mug', price: 9000 });
  const merch: Category = { name: 'Merch', counting: 'simple', pricing: 'category', price: 5000, default: true };
  assert.deepEqual(intoDefault([mug], merch).map((x) => [x.name, x.type, x.price]), [['Mug', undefined, 5000]]);
  assert.equal(GENERAL, 'General'); // only a load or save of the list changes it
  const loaded = loadedCategories(new Map([['cntrCategories', JSON.stringify([merch])]]), [mug]);
  assert.equal(GENERAL, 'Merch');
  assert.deepEqual(loaded.categories, [merch]); // no second, empty General
  assert.equal(categoryOf(loaded.categories, mug)?.name, 'Merch');
  loadedCategories(new Map(), []); // back to the default for the tests after this one
  assert.equal(GENERAL, 'General');
});

test('a one-price category sets cost too; one saved without a cost leaves each product its own', () => {
  const mug = p({ name: 'Poster A', type: 'Poster', price: 1, cost: 7 });
  const base: Category = { name: 'Poster', counting: 'simple', pricing: 'category', price: 50000 };
  assert.deepEqual(applyCategoryPrice([mug], { ...base, cost: 20000 }).map((x) => [x.price, x.cost]), [[50000, 20000]]);
  assert.deepEqual(applyCategoryPrice([mug], base).map((x) => [x.price, x.cost]), [[50000, 7]]);
});

test('repairCategories lists a past event snapshot\'s renamed or deleted category, so an expense edit shows its products', () => {
  const current: Category[] = [{ name: 'General', counting: 'simple', pricing: 'product' }, { name: 'Posters', counting: 'simple', pricing: 'product' }];
  const snapshot: Product[] = [{ id: 'p', name: 'Poster A', type: 'Poster', price: 1, cost: 0, color: '#000000' }];
  assert.deepEqual(repairCategories(current, snapshot).map((c) => c.name), ['General', 'Posters', 'Poster']);
});

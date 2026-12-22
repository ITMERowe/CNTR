// Event maths: days, totals, History edits. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crossesBreakEven, adjustCount, breakTime, defaultEventName, eventSummary, formatDay, lastSaleAt, saleTime, snapshotProducts, splitDays, todaySales, withLinkedCosts } from '../src/events.ts';
import { setLanguage } from '../src/i18n.ts';
import type { PastEvent, SaleRecord } from '../src/types.ts';

const sale = (product: string, iso: string, payment = 'Cash', price = 25000, cost = 12000): SaleRecord => ({ product, price, cost, payment, timestamp: new Date(iso) });

const T1 = '2026-10-25T03:00:00.000Z';
const BREAK = '2026-10-25T12:00:00.000Z';
const T3 = '2026-10-26T03:00:00.000Z';

function event(sales: SaleRecord[], dayBreaks: string[] = []): PastEvent {
  return {
    id: 'e1',
    name: 'Comifuro',
    startedAt: T1,
    endedAt: '2026-10-26T12:00:00.000Z',
    dayBreaks,
    products: [{ name: 'Poster', price: 30000, cost: 10000, color: '#f76495' }],
    sales,
    expenses: [],
  };
}

test('lastSaleAt is the newest sale, not the day the event was ended; no sales falls back to the end date', () => {
  const e = event([sale('Poster', T3), sale('Poster', T1)]);
  assert.equal(new Date(lastSaleAt(e)).toISOString(), T3);
  assert.equal(lastSaleAt(event([])), e.endedAt);
});

test('splitDays puts each sale in the day before the next break', () => {
  const days = splitDays([sale('Poster', T1), sale('Poster', T3)], [BREAK]);
  assert.deepEqual(days.map((day) => day.map((s) => s.timestamp.toISOString())), [[T1], [T3]]);
});

test('splitDays without breaks is one day, and todaySales is the last day', () => {
  const sales = [sale('Poster', T1), sale('Poster', T3)];
  assert.equal(splitDays(sales, []).length, 1);
  assert.deepEqual(todaySales(sales, [BREAK]).map((s) => s.timestamp.toISOString()), [T3]);
  assert.deepEqual(todaySales(sales, ['2026-10-27T00:00:00.000Z']), []);
});

test('eventSummary: net profit is product profit minus expenses', () => {
  const summary = eventSummary([sale('Gacha', T1, 'Cash', 25000, 12000), sale('Cheki', T1, 'QRIS', 15000, 5000)], [{ id: 'x', name: 'Booth', amount: 10000 }]);
  assert.deepEqual(summary, { revenue: 40000, productProfit: 23000, expenses: 10000, net: 13000, count: 2 });
});

test('adjustCount +1 copies that day\'s latest price and lands inside that day', () => {
  const before = event([sale('Poster', T1, 'Cash', 28000, 9000), sale('Poster', T3, 'Cash', 35000, 9000)], [BREAK]);
  const after = adjustCount(before, 0, 'Poster', 'Cash', 1);
  const days = splitDays(after.sales, after.dayBreaks);
  assert.equal(days[0].length, 2);
  assert.equal(days[0][1].price, 28000);
  assert.equal(days[1].length, 1);
  assert.equal(before.sales.length, 2, 'input not mutated');
});

test('adjustCount +1 on a day without that product uses the snapshot price', () => {
  const after = adjustCount(event([sale('Gacha', T1)], [BREAK]), 1, 'Poster', 'QRIS', 1);
  const added = splitDays(after.sales, after.dayBreaks)[1];
  assert.equal(added.length, 1);
  assert.deepEqual([added[0].product, added[0].payment, added[0].price, added[0].cost], ['Poster', 'QRIS', 30000, 10000]);
});

test('adjustCount +1 on the last day is never timed after the event ended', () => {
  const ended = '2026-10-26T12:00:00.000Z';
  const after = adjustCount(event([sale('Poster', ended)]), 0, 'Poster', 'Cash', 1);
  assert.ok(after.sales.every((s) => s.timestamp.getTime() <= Date.parse(ended)));
});

test('adjustCount -1 removes one matching sale on that day only, then does nothing', () => {
  const start = event([sale('Poster', T1), sale('Poster', T3)], [BREAK]);
  const once = adjustCount(start, 1, 'Poster', 'Cash', -1);
  assert.deepEqual(once.sales.map((s) => s.timestamp.toISOString()), [T1]);
  const twice = adjustCount(once, 1, 'Poster', 'Cash', -1);
  assert.deepEqual(twice.sales, once.sales);
});

test('snapshotProducts keeps a product that is no longer known, with no colour', () => {
  const products = snapshotProducts([sale('Gone', T1, 'Cash', 5000, 1000), sale('Poster', T1, 'Cash', 30000, 10000)], [{ name: 'Poster', price: 1, cost: 1, color: '#123456' }]);
  assert.deepEqual(products, [
    { name: 'Gone', price: 5000, cost: 1000, color: '' },
    { name: 'Poster', price: 30000, cost: 10000, color: '#123456' },
  ]);
});

test('defaultEventName uses the first sale\'s date, else now', () => {
  const now = new Date('2026-11-01T05:00:00.000Z');
  const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  assert.equal(defaultEventName([sale('Poster', T1)], now), `Event ${date(T1)}`);
  assert.equal(defaultEventName([], now), `Event ${date(now.toISOString())}`);
});

test('a sale is never stamped before the last End day, even if the clock went back', () => {
  const now = new Date('2026-10-25T11:50:00.000Z'); // clock corrected 10 minutes back after End day at 12:00
  const stamped = saleTime(now, [BREAK]);
  assert.ok(stamped.getTime() > new Date(BREAK).getTime());
  assert.equal(todaySales([sale('Poster', T1), { ...sale('Poster', T1), timestamp: stamped }], [BREAK]).length, 1);
  assert.equal(saleTime(new Date(T3), [BREAK]).toISOString(), T3, 'a normal clock is left alone');
});

test('End day is never stamped before today\'s last sale, so those sales end up in the ended day', () => {
  const late = sale('Poster', T3);
  const stamped = breakTime(new Date(T1), [late], []); // clock behind the last sale
  assert.equal(splitDays([late], [stamped])[0].length, 1);
  assert.equal(breakTime(new Date(T3), [sale('Poster', T1)], []), T3);
});

test('snapshotProducts keeps each product\'s payment methods', () => {
  const [poster] = snapshotProducts([sale('Poster', T1)], [{ name: 'Poster', price: 1, cost: 1, color: '#123456', payments: ['Transfer'] }]);
  assert.deepEqual(poster.payments, ['Transfer']);
});

test('dates and the default event name follow the app language, not the phone', () => {
  setLanguage('en');
  assert.equal(formatDay('2026-10-05T12:00:00.000Z'), '5 Oct 2026');
  setLanguage('id');
  assert.equal(formatDay('2026-10-05T12:00:00.000Z'), '5 Okt 2026');
  assert.equal(defaultEventName([], new Date('2026-10-05T12:00:00.000Z')), 'Acara 5 Okt 2026');
  setLanguage('en');
});

test('an expense linked to a product replaces that product item cost for every unit in the event', () => {
  const photocard = { id: 'p-photo', name: 'Photocard', price: 2000, cost: 500, color: '#f76495' };
  const sales = Array.from({ length: 300 }, () => ({ ...sale('Photocard', T1, 'Cash', 2000, 500), productId: 'p-photo' }));
  const expenses = [{ id: 'x1', name: 'Photocard print', amount: 100000, productIds: ['p-photo'] }];
  const summary = eventSummary(sales, expenses, [photocard]);
  assert.equal(summary.revenue, 600000);
  assert.equal(summary.productProfit, 600000); // no 300 × 500 item cost on top of the print run
  assert.equal(summary.net, 500000); // total cost counted is exactly the 100k expense
  // Without the link, item cost applies as usual.
  assert.equal(eventSummary(sales, [{ id: 'x1', name: 'Photocard print', amount: 100000 }], [photocard]).net, 600000 - 150000 - 100000);
});

test('linked costs: only linked products; old sales without an id match by name; other events untouched', () => {
  const products = [{ id: 'p-photo', name: 'Photocard', price: 2000, cost: 500, color: '' }];
  const old = sale('Photocard', T1, 'Cash', 2000, 500); // from before ids
  const other = sale('Poster', T1);
  const covered = withLinkedCosts([old, other], [{ id: 'x', name: 'Print', amount: 1, productIds: ['p-photo'] }], products);
  assert.deepEqual(covered.map((s) => s.cost), [0, 12000]);
  assert.equal(old.cost, 500, 'input not changed');
  assert.deepEqual(withLinkedCosts([old], [], products).map((s) => s.cost), [500]);
});

test('linked costs: a product hidden then re-added under the same name is covered for all its sales', () => {
  const products = [{ id: 'p-new', name: 'Sticker', price: 2000, cost: 500, color: '' }];
  const before = { ...sale('Sticker', T1, 'Cash', 2000, 500), productId: 'p-old' };
  const after = { ...sale('Sticker', T1, 'Cash', 2000, 500), productId: 'p-new' };
  const covered = withLinkedCosts([before, after], [{ id: 'x', name: 'Print', amount: 1, productIds: ['p-new'] }], products);
  assert.deepEqual(covered.map((s) => s.cost), [0, 0]);
});

test('snapshotProducts keeps the group, so an ended event can still total by group (Highlights)', () => {
  const [poster] = snapshotProducts([sale('Poster A3', T1)], [{ name: 'Poster A3', price: 1, cost: 1, color: '#123456', group: 'Poster' }]);
  assert.equal(poster.group, 'Poster');
});

test('bundles: minus takes a single first, then the whole bundle of that day; plus and the snapshot use the product price', () => {
  const bundled = (product: string, iso: string): SaleRecord => ({ ...sale(product, iso, 'Cash', 30000), bundleId: 'b' });
  const before = event([sale('Poster', T1), bundled('Poster', T1), bundled('Gacha', T1)], [BREAK]);
  const once = adjustCount(before, 0, 'Poster', 'Cash', -1);
  assert.equal(once.sales.length, 2);
  assert.equal(adjustCount(once, 0, 'Poster', 'Cash', -1).sales.length, 0);
  assert.equal(adjustCount(once, 1, 'Poster', 'Cash', -1), once);

  const product = { name: 'Poster', price: 35000, cost: 7000, color: '' };
  const added = adjustCount({ ...event([bundled('Poster', T1)]), products: [product] }, 0, 'Poster', 'Cash', 1);
  assert.equal(added.sales[1].price, 35000);
  assert.equal(added.sales[1].bundleId, undefined);
  assert.equal(snapshotProducts([bundled('Poster', T1)], [product])[0].price, 35000);
});

test('break even: only the sale that lifts the event out of deficit, and only with expenses', () => {
  const sale = { product: 'A', price: 100, cost: 40, payment: 'Cash', timestamp: new Date() };
  const rent = [{ id: 'e', name: 'Rent', amount: 120 }];
  assert.equal(crossesBreakEven([sale], 1, rent), false);
  assert.equal(crossesBreakEven([sale, sale], 1, rent), true); // exactly even
  assert.equal(crossesBreakEven([sale, sale, sale], 1, rent), false); // already even before
  assert.equal(crossesBreakEven([sale, sale, sale], 2, rent), true); // a bundle
  assert.equal(crossesBreakEven([sale], 1, []), false);
  assert.equal(crossesBreakEven([sale], 1, [{ id: 'e', name: 'Free', amount: 0 }]), false);
});

test('a capsule win never prices a History edit at the pull price', () => {
  const known = [{ id: 'a', name: 'Sticker', price: 15000, cost: 4000, color: '#fff' }];
  const sales = [{ product: 'Sticker', productId: 'a', price: 50000, cost: 4000, payment: 'Cash', timestamp: '2026-01-01T00:00:00.000Z', gachaId: 'g' }];
  assert.equal(snapshotProducts(sales, known)[0].price, 15000);
});

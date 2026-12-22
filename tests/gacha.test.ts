import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capsulePool, capsuleTier, drawCapsule, ROLL_MS, SPIN_MS, slices, spinPlan, spinPool, wheelAngle } from '../src/gacha.ts';
import { useDefaultName } from '../src/categories.ts';
import { planGroup } from '../src/groups.ts';

test('each variant has exactly its share of the equal slices', () => {
  const wheel = slices([40, 30, 20, 3]);
  assert.equal(wheel.length, 93);
  assert.deepEqual([0, 1, 2, 3].map((item) => wheel.filter((s) => s === item).length), [40, 30, 20, 3]);
  assert.deepEqual(slices([4, 2]), [0, 1, 0]); // reduced, and spread
  assert.deepEqual(slices([]), []);
});

test('weight 0 and sold out are off the wheel; no weight counts as 1', () => {
  const item = (name: string, weight?: number) => ({ name, price: 1, cost: 0, color: '', weight });
  const all = [item('a'), item('b', 0), item('c', 5)];
  assert.deepEqual(spinPool(all, (p) => p.name === 'c').map((p) => p.name), ['a']);
});

test('a group save writes the Gacha fields, and switching it off drops them', () => {
  const rows = [{ variant: 'A', price: 5, cost: 1, weight: 3, grandPrize: true }, { variant: 'B', price: 5, cost: 1 }];
  const shared = { color: '#000000', payments: ['Cash'], gacha: true };
  const on = planGroup('Pin', rows, shared, [], []);
  assert.ok(on.ok);
  assert.deepEqual(on.save.map((p) => [p.gacha, p.weight, p.grandPrize]), [[true, 3, true], [true, 1, undefined]]);
  const off = planGroup('Pin', on.save.map((p) => ({ id: p.id, variant: p.name.slice(4), price: 5, cost: 1 })), { ...shared, gacha: false }, on.save, []);
  assert.ok(off.ok);
  assert.ok(off.save.every((p) => !('gacha' in p) && !('weight' in p) && !('grandPrize' in p)));
});

test('a spin always stops in the drawn slice, with or without a peg pushing it back', () => {
  for (const count of [1, 2, 4, 10, 93]) {
    for (let slice = 0; slice < count; slice++) {
      for (const bounce of [0, 0.9]) {
        const values = [bounce, 0.99];
        const plan = spinPlan(slice, count, () => values.shift() ?? 0.99);
        const end = wheelAngle(SPIN_MS + ROLL_MS, plan);
        assert.ok(end.done);
        assert.ok(Math.abs(end.angle - plan.rest) < 1e-9);
        // The pointer's place, in slices: whole part is the slice under it.
        assert.equal(Math.floor((((-end.angle % 360) + 360) % 360) / plan.step), slice, `${count}/${slice}/${bounce}`);
        // It never crosses into the next slice on the way.
        for (let ms = 0; ms <= SPIN_MS + ROLL_MS; ms += 10) assert.ok(wheelAngle(ms, plan).angle < 360 * 8 - slice * plan.step);
      }
    }
  }
});

test('some spins roll back off a peg', () => {
  const back = spinPlan(1, 8, () => 0);
  assert.ok(back.rest < back.peak);
  const straight = spinPlan(1, 8, () => 0.9);
  assert.equal(straight.rest, straight.peak);
});

test('a sized wedge spins to a stop inside itself', () => {
  for (const bounce of [0, 0.9]) {
    const values = [bounce, 0.99];
    const plan = spinPlan(3, 10, () => values.shift() ?? 0.99, 4);
    const unit = (((-plan.rest % 360) + 360) % 360) / plan.step;
    assert.ok(unit >= 3 && unit < 7, String(unit));
  }
});

test('without a push-back the wheel only ever turns forwards', () => {
  for (const count of [2, 4, 10, 40]) {
    for (let slice = 0; slice < count; slice++) {
      for (const where of [0, 0.5, 0.99]) {
        const values = [0.9, where];
        const plan = spinPlan(slice, count, () => values.shift() ?? where);
        let last = 0;
        for (let ms = 0; ms <= SPIN_MS; ms += 16) {
          const { angle } = wheelAngle(ms, plan);
          assert.ok(angle >= last - 1e-9, `${count}/${slice}/${where} at ${ms}: ${angle} < ${last}`);
          last = angle;
        }
      }
    }
  }
});

test('a push-back rolls one way and stops exactly at rest', () => {
  const plan = spinPlan(1, 8, () => 0);
  let last = plan.peak;
  for (let ms = SPIN_MS; ms <= SPIN_MS + ROLL_MS; ms += 10) {
    const { angle } = wheelAngle(ms, plan);
    assert.ok(angle <= last + 1e-9 && angle >= plan.rest - 1e-9);
    last = angle;
  }
  assert.ok(Math.abs(wheelAngle(SPIN_MS + ROLL_MS, plan).angle - plan.rest) < 1e-9);
});

test('a capsule pool shares a category weight, skips sold out and other capsules, and draws by weight', () => {
  const item = (id: string, type?: string, extra = {}) => ({ id, name: id, price: 1, cost: 0, color: '', type, ...extra });
  const products = [item('a', 'Pin'), item('b', 'Pin'), item('c'), item('d', 'Pin', { stock: 0 }), item('cap', 'Pin', { prizes: [] })];
  const capsule = item('g', undefined, { prizes: [{ category: 'Pin', weight: 4 }, { productId: 'c', weight: 1, grand: true }] });
  const pool = capsulePool(capsule, products, (p) => p.stock === 0);
  assert.deepEqual(pool.map((w) => [w.product.id, w.weight, w.grand]), [['a', 2, false], ['b', 2, false], ['c', 1, true]]);
  assert.equal(drawCapsule(pool, 0).product.id, 'a');
  assert.equal(drawCapsule(pool, 0.5).product.id, 'b');
  assert.equal(drawCapsule(pool, 0.99).product.id, 'c');
});

test('"All of" the default category finds its products whatever it is called', () => {
  useDefaultName([{ name: 'Fanservice', counting: 'simple', pricing: 'product', default: true }]);
  const item = (id: string, extra = {}) => ({ id, name: id, price: 1, cost: 0, color: '', ...extra });
  const pool = capsulePool(item('g', { prizes: [{ category: 'Fanservice', weight: 1 }] }), [item('cheki')], () => false);
  assert.deepEqual(pool.map((w) => w.product.id), ['cheki']);
  useDefaultName([]);
});

test('the show follows the ticked entry, not one item of a big category', () => {
  const item = (id: string, type?: string, extra = {}) => ({ id, name: id, price: 1, cost: 0, color: '', type, ...extra });
  const products = [...Array.from({ length: 40 }, (_, i) => item(`card${i}`, 'Card')), item('a'), item('b'), item('c')];
  const pool = capsulePool(item('g', undefined, { prizes: [{ category: 'Card', weight: 12 }, { productId: 'a', weight: 4 }, { productId: 'b', weight: 1 }, { productId: 'c', weight: 3, grand: true }] }), products, () => false);
  const tier = (id: string) => capsuleTier(pool, pool.find((w) => w.product.id === id)!);
  assert.deepEqual([tier('card0'), tier('a'), tier('b'), tier('c')], [1, 2, 2, 5]);
});

test('a category is drawn as one: many single picks never beat a heavier whole category', () => {
  const item = (id: string, type?: string, extra = {}) => ({ id, name: id, price: 1, cost: 0, color: '', type, ...extra });
  const products = [item('card1', 'Card'), item('card2', 'Card'), ...['f1', 'f2', 'f3'].map((id) => item(id))];
  const pool = capsulePool(item('g', undefined, { prizes: [{ category: 'Card', weight: 4 }, { productId: 'f1', weight: 3 }, { productId: 'f2', weight: 3 }, { productId: 'f3', weight: 2 }] }), products, () => false);
  const share = (ids: string[]) => pool.filter((w) => ids.includes(w.product.id!)).reduce((sum, w) => sum + w.weight, 0);
  assert.equal(share(['card1', 'card2']), 4);
  assert.equal(share(['f1', 'f2', 'f3']), 3);
  assert.equal(share(['f1']), 3 * 3 / 8);
});

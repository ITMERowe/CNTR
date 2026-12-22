// Gacha maths (pure, unit-tested): a variant's weight is its number of equal slices on the wheel, so what is seen is the odds.
import { GENERAL, inCategory } from './categories.ts';
import type { Product } from './types.ts';

export const MAX_WEIGHT = 99;
export const weightOf = (product: Product) => product.weight ?? 1;

/** The variants a spin can land on: weight above 0 and not sold out. */
export const spinPool = (members: Product[], isOut: (product: Product) => boolean) => members.filter((product) => weightOf(product) > 0 && !isOut(product));

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** One entry per slice, as indexes into `weights`: each gets weight/common divisor of them, spread around the wheel. */
export function slices(weights: number[]): number[] {
  const unit = weights.reduce(gcd, 0) || 1;
  return weights
    .flatMap((weight, item) => Array.from({ length: weight / unit }, (_, k) => ({ item, at: (k + 0.5) / (weight / unit) })))
    .sort((a, b) => a.at - b.at)
    .map((slice) => slice.item);
}

/** The spin's two parts (ms): losing speed, then, when a peg wins, rolling back off it. */
export const SPIN_MS = 7500;
/** The push-back: the sprung pointer shoves (PUSH), then the wheel coasts until friction stops it. */
const PUSH_MS = 220;
const COAST_MS = 1100;
export const ROLL_MS = PUSH_MS + COAST_MS;
const TURNS = 7;

/**
 * Where a spin onto the slice from `slice` to `slice + span` (of `count` units, clockwise from the top) goes, in degrees turned. `peak` is as far as it gets,
 * `rest` where it stops: they differ when the next peg is too much for it and pushes it back. Both are inside the slice,
 * so this is show only: the winner and the odds are already decided. `random` is 0 to 1.
 */
export function spinPlan(slice: number, count: number, random: () => number = Math.random, span = 1) {
  const step = 360 / count;
  const width = span * step;
  const peg = 360 * (TURNS + 1) - slice * step;
  // Pegs are only drawn up to 60 slices; a lone slice has nothing to roll back into.
  if (span < count && count <= 60 && random() < 0.25) {
    return { step, peak: peg - 0.5, rest: peg - Math.min(14, width * 0.45) * (0.5 + random() * 0.5) };
  }
  const rest = peg - width * (0.2 + random() * 0.6);
  return { step, peak: rest, rest };
}

/** The wheel's angle `ms` after Spin, and whether it has stopped. */
/** `even`: the pegs are evenly spaced, so they can hold the wheel back one by one. */
export function wheelAngle(ms: number, { step, peak, rest }: ReturnType<typeof spinPlan>, even = true) {
  if (ms < SPIN_MS) {
    const part = ms / SPIN_MS;
    // Fast off the hand, then a long crawl, like a wheel losing speed to friction.
    const free = peak * (1 - (1 - part) ** 4);
    // Each peg holds it back coming in and lets it jump going out, felt more as it slows. It fades over the last slice
    // by distance, not time, so the wheel never drifts backwards by itself: only a push-back does that. Under 1, it never carries the wheel over a peg early.
    const grip = even && step >= 6 ? 0.6 * Math.min(1, part * 1.5, (peak - free) / step) : 0;
    return { angle: free - ((grip * step) / (2 * Math.PI)) * Math.sin((2 * Math.PI * free) / step), done: false };
  }
  if (peak === rest) return { angle: rest, done: true };
  // Stalled on the peg: speed builds from nothing while the pointer pushes, then constant friction takes it to a stop.
  // `top` is the speed at the end of the push that makes the two distances add up to the way back.
  const top = (peak - rest) / ((2 * PUSH_MS) / Math.PI + COAST_MS / 2);
  const push = Math.min(ms - SPIN_MS, PUSH_MS);
  const coast = Math.min(Math.max(0, ms - SPIN_MS - PUSH_MS), COAST_MS);
  const pushed = ((top * 2 * PUSH_MS) / Math.PI) * (1 - Math.cos((Math.PI * push) / (2 * PUSH_MS)));
  const coasted = top * (coast - coast ** 2 / (2 * COAST_MS));
  return { angle: peak - pushed - coasted, done: ms >= SPIN_MS + ROLL_MS };
}

export interface CapsuleWin {
  product: Product;
  weight: number;
  grand: boolean;
  /** The weight of its category's slice: how rare the seller made it. */
  entry: number;
}

/** What a capsule pull can win: each entry's product, or its category's products sharing the weight. Sold out and capsule products are left out. */
export function capsulePool(capsule: Product, products: Product[], isOut: (product: Product) => boolean): CapsuleWin[] {
  const wins = new Map<Product, CapsuleWin>();
  const open = products.filter((product) => !product.prizes && !isOut(product));
  for (const prize of capsule.prizes ?? []) {
    const members = open.filter((product) => (prize.productId ? product.id === prize.productId : inCategory(product, prize.category!)));
    for (const product of members) {
      const win = wins.get(product) ?? { product, weight: 0, grand: false, entry: 0 };
      win.weight += prize.weight / members.length;
      win.grand ||= Boolean(prize.grand);
      win.entry = Math.max(win.entry, prize.weight);
      wins.set(product, win);
    }
  }
  // A category is drawn as one, then one of its items: singly picked items share one slice, as big as the heaviest of
  // them, so ticking many of them never outweighs a category ticked whole with a higher weight.
  const groups = new Map<string, CapsuleWin[]>();
  for (const win of wins.values()) {
    const key = (win.product.type || GENERAL).toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), win]);
  }
  for (const group of groups.values()) {
    const share = Math.max(...group.map((win) => win.entry));
    const sum = group.reduce((total, win) => total + win.weight, 0);
    for (const win of group) Object.assign(win, { weight: (win.weight / sum) * share, entry: share });
  }
  return [...wins.values()].filter((win) => win.weight > 0);
}

/** One win by weight; `random` is 0 to 1. */
export function drawCapsule(pool: CapsuleWin[], random: number) {
  let roll = random * pool.reduce((sum, win) => sum + win.weight, 0);
  return pool.find((win) => (roll -= win.weight) < 0) ?? pool[pool.length - 1];
}

/** The pull's show, 1 to 5 (blue, green, purple, red, holo): by its category's share of the weights; grand prizes get 5. */
export function capsuleTier(pool: CapsuleWin[], win: CapsuleWin) {
  if (win.grand) return 5;
  const share = win.entry / pool.reduce((sum, other) => sum + other.weight, 0);
  return share >= 0.3 ? 1 : share >= 0.15 ? 2 : share >= 0.08 ? 3 : 4;
}

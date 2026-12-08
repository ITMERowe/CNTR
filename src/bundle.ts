// Bundle rules ("3 posters for a set price"). Type-only imports plus explicit extensions, so Node can test it directly.
import { productPayments } from './payments.ts';
import type { Bundle, Product, SaleRecord } from './types.ts';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const bundleFor = (bundles: Bundle[], type: string) => bundles.find((bundle) => same(bundle.type, type));

export const isBundle = (size: number, price: number) => Number.isInteger(size) && size >= 2 && Number.isFinite(price) && price > 0;

/** Sets a type's bundle; an unusable size or price removes it. */
export function withBundle(bundles: Bundle[], type: string, size: number, price: number): Bundle[] {
  const others = bundles.filter((bundle) => !same(bundle.type, type));
  return isBundle(size, price) ? [...others, { type, size, price }] : others;
}

/** Each item's part of the bundle price; the leftover goes to the first items, so the sum is exact. */
export function splitPrice(total: number, size: number): number[] {
  const unit = Number.isInteger(total) ? 1 : 100;
  const units = Math.round(total * unit);
  return Array.from({ length: size }, (_, i) => (Math.floor(units / size) + (i < units % size ? 1 : 0)) / unit);
}

export const sharedPayments = (picks: Product[]) => (picks.length ? productPayments(picks[0]).filter((method) => picks.every((pick) => productPayments(pick).includes(method))) : []);

/** What a minus removes: the latest single sale, else the latest bundle sale (which takes its whole bundle). */
export function undoTarget(daySales: SaleRecord[], product: string, payment: string): SaleRecord | undefined {
  const matches = daySales.filter((sale) => sale.product === product && sale.payment === payment).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  return matches.filter((sale) => !sale.bundleId).pop() ?? matches.pop();
}

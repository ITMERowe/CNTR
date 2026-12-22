// Bundle rules ("3 posters for a set price"). Type-only imports plus explicit extensions, so Node can test it directly.
import { productPayments } from './payments.ts';
import type { Product, SaleRecord } from './types.ts';

export const isBundle = (size: number, price: number) => Number.isInteger(size) && size >= 2 && Number.isFinite(price) && price > 0;

/** A category's bundles, smallest first; data saved before there could be several holds one. */
export const bundlesOf = (category?: { bundles?: { size: number; price: number }[]; bundle?: { size: number; price: number } }) => category?.bundles ?? (category?.bundle ? [category.bundle] : []);

/** Each item's part of the bundle price; the leftover goes to the first items, so the sum is exact. `cents`: the currency has cents, so even a whole total splits in cents ($10 / 3 = 3.34, 3.33, 3.33). */
export function splitPrice(total: number, size: number, cents = false): number[] {
  const unit = Number.isInteger(total) && !cents ? 1 : 100;
  const units = Math.round(total * unit);
  return Array.from({ length: size }, (_, i) => (Math.floor(units / size) + (i < units % size ? 1 : 0)) / unit);
}

/** One more pick of `product` fits its stock. A product with no stock number is not counted, so it never runs out. */
export const stockLeft = (picks: Product[], product: Product) => product.stock === undefined || picks.filter((item) => item.id === product.id).length < product.stock;

export const sharedPayments = (picks: Product[]) => (picks.length ? productPayments(picks[0]).filter((method) => picks.every((pick) => productPayments(pick).includes(method))) : []);

/** What a minus removes: the latest single sale, else the latest bundle sale (which takes its whole bundle). */
export function undoTarget(daySales: SaleRecord[], product: string, payment: string, tileOf = (sale: SaleRecord) => sale.product): SaleRecord | undefined {
  const matches = daySales.filter((sale) => tileOf(sale) === product && sale.payment === payment).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  return matches.filter((sale) => !sale.bundleId).pop() ?? matches.pop();
}

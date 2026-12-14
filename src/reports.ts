// Pure report calculations, shared by the report screens and compare views.
import { eventSummary, withLinkedCosts } from './events.ts'; // explicit extensions so `node --test` can load it
import { GENERAL, isStock } from './categories.ts';
import type { Category, PastEvent, Product, SaleRecord } from './types.ts';

export interface ProductTotals {
  name: string;
  color: string;
  count: number;
  revenue: number;
  profit: number;
  /** A Stock category's row: its variants, listed under it. */
  items?: ProductTotals[];
}

export function totals(sales: SaleRecord[]) {
  return sales.reduce(
    (acc, sale) => {
      acc.revenue += sale.price;
      acc.profit += sale.price - sale.cost;
      return acc;
    },
    { revenue: 0, profit: 0 },
  );
}

/** Whole percentages that add up to exactly 100 (largest remainder), so a legend never totals 99 or 101. */
export function roundedShares(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) return values.map(() => 0);
  const exact = values.map((value) => (value / total) * 100);
  const shares = exact.map(Math.floor);
  const left = 100 - shares.reduce((sum, share) => sum + share, 0);
  const byRemainder = exact.map((value, i) => ({ i, rest: value - shares[i] })).sort((a, b) => b.rest - a.rest);
  for (const { i } of byRemainder.slice(0, left)) shares[i] += 1;
  return shares;
}

export function marginPercent(revenue: number, profit: number) {
  return revenue ? (profit / revenue) * 100 : 0;
}

// Per-product totals for a set of sales. Products that were sold but are no longer in the
// product list (e.g. deactivated) are still included so the breakdown matches the revenue.
export function buildProductBreakdown(sales: SaleRecord[], products: Product[], colorFor: (name: string) => string = () => ''): ProductTotals[] {
  const productTotals = new Map<string, { count: number; revenue: number; profit: number }>();
  for (const sale of sales) {
    const entry = productTotals.get(sale.product) ?? { count: 0, revenue: 0, profit: 0 };
    entry.count += 1;
    entry.revenue += sale.price;
    entry.profit += sale.price - sale.cost;
    productTotals.set(sale.product, entry);
  }

  const known = new Set(products.map((product) => product.name));
  const orphanProducts = [...productTotals.keys()]
    .filter((name) => !known.has(name))
    .map((name) => ({ name, color: colorFor(name) }));

  return [...products, ...orphanProducts].map((product) => ({
    name: product.name,
    color: product.color,
    ...(productTotals.get(product.name) ?? { count: 0, revenue: 0, profit: 0 }),
  }));
}

/**
 * Report rows: a Stock category is one row (its variants inside `items`), its bundle sales one more row of their own;
 * everything else stays one row per product. Only what sold, most sales first.
 */
export function buildReportRows(sales: SaleRecord[], products: Product[], colorFor: (name: string) => string, categories: Category[], bundleLabel: (category: string) => string): ProductTotals[] {
  const byName = new Map(products.map((product) => [product.name, product]));
  const stockOf = (name: string) => {
    const product = byName.get(name);
    return product && isStock(categories, product) ? product.type || GENERAL : undefined;
  };
  // A bundle sale was a bundle when sold, whatever its category counts today.
  const isBundle = (sale: SaleRecord) => Boolean(sale.bundleId) && byName.has(sale.product);
  const sold = buildProductBreakdown(sales.filter((sale) => !isBundle(sale)), products, colorFor).filter((row) => row.count > 0);
  const out: ProductTotals[] = [];
  const groups = new Map<string, ProductTotals[]>();
  for (const row of sold) {
    const category = stockOf(row.name);
    if (category === undefined) out.push(row);
    else groups.set(category, [...(groups.get(category) ?? []), row]);
  }
  const sum = (rows: ProductTotals[], key: 'count' | 'revenue' | 'profit') => rows.reduce((total, row) => total + row[key], 0);
  for (const [category, items] of groups) {
    items.sort(byBest);
    out.push({ name: category, color: items[0].color, count: sum(items, 'count'), revenue: sum(items, 'revenue'), profit: sum(items, 'profit'), items });
  }
  const bundles = new Map<string, { ids: Set<string>; revenue: number; profit: number; color: string }>();
  for (const sale of sales.filter(isBundle)) {
    const category = byName.get(sale.product)!.type || GENERAL;
    const entry = bundles.get(category) ?? { ids: new Set<string>(), revenue: 0, profit: 0, color: byName.get(sale.product)?.color ?? '' };
    entry.ids.add(sale.bundleId as string);
    entry.revenue += sale.price;
    entry.profit += sale.price - sale.cost;
    bundles.set(category, entry);
  }
  for (const [category, entry] of bundles) out.push({ name: bundleLabel(category), color: entry.color, count: entry.ids.size, revenue: entry.revenue, profit: entry.profit });
  return out.sort(byBest);
}

const byBest = (a: ProductTotals, b: ProductTotals) => b.count - a.count || b.revenue - a.revenue;

export function getEventSummary(event: PastEvent) {
  const { revenue, productProfit, expenses, net, count } = eventSummary(event.sales, event.expenses, event.products);
  return {
    revenue,
    profit: productProfit,
    net,
    margin: marginPercent(revenue, productProfit),
    salesCount: count,
    expenses,
    breakdown: buildProductBreakdown(withLinkedCosts(event.sales, event.expenses, event.products), event.products).filter((product) => product.count > 0),
  };
}

/** Units sold per product in two events, busiest products first. */
export function compareProductCounts(left: PastEvent, right: PastEvent, limit = 6) {
  const leftCounts = new Map(getEventSummary(left).breakdown.map((item) => [item.name, item.count]));
  const rightCounts = new Map(getEventSummary(right).breakdown.map((item) => [item.name, item.count]));
  return [...new Set([...leftCounts.keys(), ...rightCounts.keys()])]
    .map((name) => ({ name, leftCount: leftCounts.get(name) ?? 0, rightCount: rightCounts.get(name) ?? 0 }))
    .sort((a, b) => b.leftCount + b.rightCount - (a.leftCount + a.rightCount))
    .slice(0, limit);
}

// Category rules and the one-time update from Stock mode. Type-only imports plus explicit extensions, so Node can test it directly.
import type { Bundle, Category, Product } from './types.ts';

export const GENERAL = 'General';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const categoryOf = (categories: Category[], product: Product) => categories.find((category) => same(category.name, product.type || GENERAL));

export const isStock = (categories: Category[], product: Product) => categoryOf(categories, product)?.counting === 'stock';

/** Adds a category, or replaces `oldName`'s (keeping its place). A name that matches another entry without case leaves the list as it was. */
export function withCategory(list: Category[], category: Category, oldName?: string): Category[] {
  if (list.some((other) => same(other.name, category.name) && !(oldName !== undefined && same(other.name, oldName)))) return list;
  const at = oldName === undefined ? -1 : list.findIndex((other) => same(other.name, oldName));
  return at < 0 ? [...list, category] : list.map((other, i) => (i === at ? category : other));
}

export const applyCategoryPrice = (products: Product[], category: Category): Product[] =>
  products.map((product) => (category.pricing === 'category' && category.price !== undefined && same(product.type || GENERAL, category.name) ? { ...product, price: category.price } : { ...product }));

const renamed = (product: Product, from: string, to: string): Product => {
  if (!product.type || !same(product.type, from)) return product;
  const prefix = `${product.type} `;
  return { ...product, type: to, name: product.name.startsWith(prefix) ? `${to} ${product.name.slice(prefix.length)}` : product.name };
};

export const renameCategory = (products: Product[], from: string, to: string): Product[] => products.map((product) => renamed(product, from, to));

/** Full names that would repeat if the products of `from` moved to `to`. */
export function moveBlocked(products: Product[], from: string, to: string): string[] {
  const names = new Set(products.filter((product) => !same(product.type || GENERAL, from)).map((product) => product.name.toLowerCase()));
  return products.filter((product) => same(product.type || GENERAL, from)).map((product) => renamed(product, from, to).name).filter((name) => names.has(name.toLowerCase()));
}

/** Appends a Simple category for any product type without one. */
export function repairCategories(categories: Category[], products: Product[]): Category[] {
  const out = [...categories];
  for (const product of products) {
    const name = product.type || GENERAL;
    if (!out.some((category) => same(category.name, name))) out.push({ name, counting: 'simple', pricing: 'product' });
  }
  return out;
}

const STOCK_NO_TYPE = 'General (stock)';

/** Moves the two old lists and the bundles into one list plus categories. Never changes a price or a stock number. Merged lists passed back in (other lists empty) come out the same. */
export function migrateToCategories(old: { products: Product[]; history: Product[]; stockProducts: Product[]; stockHistory: Product[]; bundles: Bundle[] }) {
  const stockNames = new Set([...old.stockProducts, ...old.stockHistory].map((product) => product.name.toLowerCase()));
  const simpleNames = new Set([...old.products, ...old.history].map((product) => product.name.toLowerCase()));
  const renames = new Map<string, string>();
  const rename = (name: string) => {
    if (!stockNames.has(name.toLowerCase())) return name;
    if (!renames.has(name)) {
      let n = 2;
      while (stockNames.has(`${name} ${n}`.toLowerCase()) || simpleNames.has(`${name} ${n}`.toLowerCase())) n++;
      simpleNames.add(`${name} ${n}`.toLowerCase());
      renames.set(name, `${name} ${n}`);
    }
    return renames.get(name) as string;
  };
  const fromSimple = (list: Product[]) => list.map((product) => ({ ...product, name: rename(product.name) }));
  const fromStock = (list: Product[]) => list.map((product) => (product.type ? { ...product } : { ...product, type: STOCK_NO_TYPE }));
  const merge = (...lists: Product[][]) => {
    const seen = new Set<string>();
    return lists.flat().filter((product) => !seen.has(product.name.toLowerCase()) && !!seen.add(product.name.toLowerCase()));
  };
  const products = merge(fromSimple(old.products), fromStock(old.stockProducts));
  const history = merge(fromSimple(old.history), fromStock(old.stockHistory));
  const categories: Category[] = [];
  // A category holding any stock number counts as Stock; products with no type are General.
  for (const product of [...products, ...history]) {
    const name = product.type || GENERAL;
    const at = categories.findIndex((category) => same(category.name, name));
    if (at < 0) categories.push({ name, counting: product.stock !== undefined ? 'stock' : 'simple', pricing: 'product' });
    else if (product.stock !== undefined) categories[at].counting = 'stock';
  }
  for (const category of categories) {
    const bundle = category.counting === 'stock' ? old.bundles.find((item) => same(item.type, category.name)) : undefined;
    if (bundle) category.bundle = { size: bundle.size, price: bundle.price };
  }
  // The brief's order: stock categories first (by first product), then the rest.
  categories.sort((a, b) => Number(b.counting === 'stock') - Number(a.counting === 'stock'));
  return { categories, products, history, renamed: [...renames].map(([from, to]) => ({ from, to })) };
}

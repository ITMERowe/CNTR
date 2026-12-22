// Category rules and the one-time update from Stock mode. Type-only imports plus explicit extensions, so Node can test it directly.
import type { Bundle, Category, Product } from './types.ts';

const DEFAULT_NAME = 'General';
/** The default category's name (a live binding: renaming it changes every `product.type || GENERAL`). */
export let GENERAL = DEFAULT_NAME;
/** Takes the name from the list's `default` entry, else General. */
export const useDefaultName = (list: Category[]) => (GENERAL = list.find((category) => category.default)?.name ?? DEFAULT_NAME);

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
  products.map((product) => (category.pricing === 'category' && category.price !== undefined && same(product.type || GENERAL, category.name) ? { ...product, price: category.price, ...(category.cost !== undefined && { cost: category.cost }) } : { ...product }));

/** The product's real name: "Group Variant", unless the variant already starts with the group as a whole word ("POSTER set", not "Posters"). */
export function groupedName(group: string, variant: string) {
  if (!group) return variant;
  if (!variant) return group;
  const rest = variant.slice(group.length);
  return same(variant.slice(0, group.length), group) && (rest === '' || rest.startsWith(' ')) ? variant : `${group} ${variant}`;
}

/** The name without the type its category puts in front (every category but General, whose type is empty). */
export const shortName = (product: Pick<Product, 'name' | 'type'>) => (product.type && product.name.startsWith(`${product.type} `) ? product.name.slice(product.type.length + 1) : product.name);

/**
 * The one name rule for the product editor and category moves: `product`'s name and type in category `to`, from `bare` (the
 * name without a category prefix; `product` is null for a new one). Same category and same bare name: both kept exactly, so an
 * unrelated edit never renames (older or updated data may not follow the rule). Otherwise every category but General puts its
 * name in front, unless `bare` already starts with it; General has no type and adds nothing. A move longer than `max` is cut.
 */
export function placedName(product: Pick<Product, 'name' | 'type'> | null | undefined, to: string, bare: string, max = Infinity): { name: string; type?: string } {
  if (product && same(product.type || GENERAL, to) && bare === shortName(product)) return { name: product.name, type: product.type };
  const type = same(to, GENERAL) ? undefined : to;
  return { name: (type ? groupedName(type, bare) : bare).slice(0, max), type };
}

/**
 * A product of `from` once its category is saved as `to`. A move (Delete into another category) follows placedName. A rename
 * (also of case only) swaps the old "<type> " prefix (any case) for the new one and keeps any other name, so names that carry
 * the prefix follow it and nothing is lost; a General product, or a rename into General, follows placedName. The same name: nothing changes.
 */
const renamed = (product: Product, from: string, to: string, move = false): Product => {
  if (!same(product.type || GENERAL, from)) return product;
  let placed: { name: string; type?: string };
  if (from === to) placed = { name: product.name, type: product.type };
  else if (move || !product.type || same(to, GENERAL)) placed = placedName(null, to, shortName(product));
  else {
    const prefixed = same(product.name.slice(0, product.type.length + 1), `${product.type} `); // legacy type case may differ from the name's
    placed = { name: prefixed ? `${to} ${product.name.slice(product.type.length + 1)}` : product.name, type: to };
  }
  const copy = { ...product, ...placed };
  if (!copy.type) delete copy.type;
  return copy;
};

/** `move`: Delete moving the products into another category; otherwise a rename of `from` to `to`. */
export const renameCategory = (products: Product[], from: string, to: string, move = false): Product[] => (same(from, to) && same(to, GENERAL) ? products : products.map((product) => {
  const next = renamed(product, from, to, move);
  // A capsule's category prizes follow the category.
  return next.prizes?.some((prize) => prize.category && same(prize.category, from)) ? { ...next, prizes: next.prizes.map((prize) => (prize.category && same(prize.category, from) ? { ...prize, category: to } : prize)) } : next;
}));

export const inCategory = (product: Product, name: string) => same(product.type || GENERAL, name);

/** The products after `category` is saved over `from` (a rename, or with `move` a delete that moves them in): renamed, then priced. */
export const intoCategory = (products: Product[], category: Category, from = category.name, move = false) => applyCategoryPrice(renameCategory(products, from, category.name, move), category);

/** Saving the default category: a rename changes no product (they have no type), only the name they are found by; prices follow as usual. */
export function intoDefault(products: Product[], category: Category) {
  const before = GENERAL;
  GENERAL = category.name;
  try {
    return applyCategoryPrice(products, category);
  } finally {
    GENERAL = before;
  }
}

/**
 * Full names that would repeat if the products of `from` moved to (or, without `move`, were renamed to) `to`: a name another
 * product already has, or one two of the moved products would share (two that already shared it are not new, so not listed).
 */
export function moveBlocked(products: Product[], from: string, to: string, move = false): string[] {
  const names = new Set(products.filter((product) => !same(product.type || GENERAL, from)).map((product) => product.name.toLowerCase()));
  const moved = products.filter((product) => same(product.type || GENERAL, from));
  const before = new Map<string, Set<string>>();
  const exact = new Map<string, Set<string>>();
  const out: string[] = [];
  for (const product of moved) {
    const name = renamed(product, from, to, move).name;
    const key = name.toLowerCase();
    const olds = before.get(key) ?? new Set<string>();
    olds.add(product.name.toLowerCase());
    before.set(key, olds);
    // Exact too: products differing only in case must not end up exactly equal (loading keeps one per exact name).
    const exactOlds = exact.get(name) ?? new Set<string>();
    exactOlds.add(product.name);
    exact.set(name, exactOlds);
    if ((names.has(key) || olds.size > 1 || exactOlds.size > 1) && !out.some((item) => same(item, name))) out.push(name);
  }
  return out;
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
  const simpleUsesGeneral = [...old.products, ...old.history].some((product) => !product.type || same(product.type, GENERAL));
  const stockOrigin = new WeakSet<Product>();
  const fromStock = (list: Product[]) =>
    list.map((product) => {
      const type = !product.type || (simpleUsesGeneral && same(product.type, GENERAL)) ? STOCK_NO_TYPE : product.type;
      const copy = { ...product, type };
      stockOrigin.add(copy);
      return copy;
    });
  // Live products are never dropped, even with a repeated name; only history is deduped.
  const dedupe = (list: Product[]) => {
    const seen = new Set<string>();
    return list.filter((product) => !seen.has(product.name.toLowerCase()) && !!seen.add(product.name.toLowerCase()));
  };
  const products = [...fromSimple(old.products), ...fromStock(old.stockProducts)];
  const history = dedupe([...fromSimple(old.history), ...fromStock(old.stockHistory)]);
  const categories: Category[] = [];
  // First run: a category with any product from the old stock lists is Stock. Re-run: a defined stock number makes it Stock.
  for (const product of [...products, ...history]) {
    const name = product.type || GENERAL;
    const stock = stockOrigin.has(product) || product.stock !== undefined;
    const at = categories.findIndex((category) => same(category.name, name));
    if (at < 0) categories.push({ name, counting: stock ? 'stock' : 'simple', pricing: 'product' });
    else if (stock) categories[at].counting = 'stock';
  }
  // A bundle whose type matches no product still makes its Stock category.
  for (const bundle of old.bundles) if (!categories.some((category) => same(category.name, bundle.type))) categories.push({ name: bundle.type, counting: 'stock', pricing: 'product' });
  for (const category of categories) {
    const bundle = category.counting === 'stock' ? old.bundles.find((item) => same(item.type, category.name)) : undefined;
    if (bundle) category.bundle = { size: bundle.size, price: bundle.price };
  }
  // The brief's order: stock categories first (by first product), then the rest.
  categories.sort((a, b) => Number(b.counting === 'stock') - Number(a.counting === 'stock'));
  return { categories, products, history, renamed: [...renames].map(([from, to]) => ({ from, to })) };
}

/** A category with no colour of its own wears the app's accent (--accent in style.css). */
export const ACCENT = '#fd6e6e';

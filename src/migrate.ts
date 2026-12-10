// One-time copy of the old localStorage data into the database, and the one-time move to categories. Node can test it directly.
import { GENERAL, migrateToCategories, repairCategories, useDefaultName } from './categories.ts';
import type { KvStore } from './kv';
import type { Category, Product } from './types.ts';

/**
 * Every key the app's data lives under. Old saved reports (`cntrSavedReports`, `cntrImportedEventReport`) were
 * dropped when events replaced them: they are no longer read, backed up or restored, but never deleted.
 */
export const DATA_KEYS = ['cntrProducts', 'cntrProductHistory', 'cntrSales', 'cntrEventCosts', 'cntrLiveEvent', 'cntrEvents', 'cntrSettings', 'cntrCategories', 'cntrStockProducts', 'cntrStockProductHistory', 'cntrStockBundles', 'cntrPictures'];
/** Old saved reports: no longer read or restored; kept once in an automatic backup when events arrive (main.ts). */
export const DROPPED_KEYS = ['cntrSavedReports', 'cntrImportedEventReport'];
export const MIGRATED_FLAG = 'cntrMeta.migratedFromLocalStorage';

export type MigrationResult = 'already-done' | 'nothing-to-copy' | 'copied';

/**
 * Copies the legacy values into `store`, reads them back to check they match, and only then marks the
 * migration done. The legacy values are never changed or deleted. Safe to rerun: values are written by key,
 * so a rerun replaces rather than duplicates, and once the flag is set it does nothing.
 */
export async function migrateFromLegacy(store: KvStore, legacy: Pick<Storage, 'getItem'>): Promise<MigrationResult> {
  if ((await store.readAll()).has(MIGRATED_FLAG)) return 'already-done';

  const copies = new Map<string, string>();
  for (const key of DATA_KEYS) {
    const value = legacy.getItem(key);
    if (value !== null) copies.set(key, value);
  }
  // Before the flag is set the app never writes to the store, so any values there are from an earlier
  // interrupted attempt and are safe to replace with the legacy originals.
  if (copies.size) await store.write(copies);

  const stored = await store.readAll();
  for (const [key, value] of copies) {
    if (stored.get(key) !== value) throw new Error(`Copied data did not match for ${key}`);
  }
  await store.write(new Map([[MIGRATED_FLAG, new Date().toISOString()]]));
  return copies.size ? 'copied' : 'nothing-to-copy';
}

const OLD_LISTS = ['cntrProducts', 'cntrProductHistory', 'cntrStockProducts', 'cntrStockProductHistory', 'cntrStockBundles'];

/** A stored list, [] when missing or not a list, null when it cannot be read. */
function readList(stored: Map<string, string>, key: string): unknown[] | null {
  try {
    const value: unknown = JSON.parse(stored.get(key) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return null; // damaged: never overwrite it with a list built without it
  }
}

/**
 * True while `cntrCategories` is missing and the update cannot run because a list it reads is damaged. Writing
 * `cntrCategories` then would stop the update for good, so nothing may write it until the list is readable.
 */
export const updateBlocked = (stored: Map<string, string>) => !stored.has('cntrCategories') && [...OLD_LISTS, 'cntrSales'].some((key) => readList(stored, key) === null);

/**
 * The category update for a stored map: the new values (categories, both product lists, and the live sales when a renamed
 * product had any) and the renamed products, or null when there is nothing to do.
 */
export function categoryUpdate(stored: Map<string, string>) {
  if (stored.has('cntrCategories')) return null;
  const lists = OLD_LISTS.map((key) => readList(stored, key));
  if (lists.some((list) => list === null) || !lists.slice(0, 4).some((list) => list!.length)) return null;
  const [products, history, stockProducts, stockHistory, bundles] = lists as never[][];
  const out = migrateToCategories({ products, history, stockProducts, stockHistory, bundles });
  const values = new Map([
    ['cntrCategories', JSON.stringify(out.categories)],
    ['cntrProducts', JSON.stringify(out.products)],
    ['cntrProductHistory', JSON.stringify(out.history)],
  ]);
  // A renamed Simple product's live sales follow it by id; its old name now belongs to the Stock product. Sales without an id stay.
  const to = new Map(out.renamed.map((item) => [item.from, item.to]));
  const newName = new Map(([...products, ...history] as Product[]).filter((product) => product.id && to.has(product.name)).map((product) => [product.id as string, to.get(product.name) as string]));
  if (newName.size) {
    const sales = readList(stored, 'cntrSales') as { product: string; productId?: string }[] | null;
    if (sales === null) return null; // damaged sales: wait, never leave them under the wrong product
    if (sales.some((sale) => sale.productId && newName.has(sale.productId))) {
      values.set('cntrSales', JSON.stringify(sales.map((sale) => (sale.productId && newName.has(sale.productId) ? { ...sale, product: newName.get(sale.productId) } : sale))));
    }
  }
  return { values, renamed: out.renamed };
}

export const updatedValues = (stored: Map<string, string>): Map<string, string> | null => categoryUpdate(stored)?.values ?? null;

/**
 * The categories to use after load: stored ones plus a Simple one for any type without one, and General. `save` only when
 * `cntrCategories` is stored: while it is missing (the update skipped a damaged list) writing it would stop the update for good.
 */
export function loadedCategories(stored: Map<string, string>, products: Product[]) {
  const raw = stored.get('cntrCategories');
  const read = readList(stored, 'cntrCategories');
  const list = (read ?? []) as Category[];
  // Damaged or not a list: never saved over here (storage.loadCategories keeps a copy aside and tells the seller).
  const healthy = read !== null && (raw === undefined || Array.isArray(JSON.parse(raw)));
  // The default category (General unless renamed) always exists, so a fresh install can add a product at once.
  useDefaultName(list);
  const categories = repairCategories(list, products);
  if (!categories.some((category) => category.name.toLowerCase() === GENERAL.toLowerCase())) categories.push({ name: GENERAL, counting: 'simple', pricing: 'product' });
  return { categories, save: raw !== undefined && healthy && categories.length > list.length };
}

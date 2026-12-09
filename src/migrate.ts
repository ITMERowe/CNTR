// One-time copy of the old localStorage data into the database, and the one-time move to categories. Node can test it directly.
import { GENERAL, migrateToCategories, repairCategories } from './categories.ts';
import type { KvStore } from './kv';
import type { Category, Product } from './types.ts';

/**
 * Every key the app's data lives under. Old saved reports (`cntrSavedReports`, `cntrImportedEventReport`) were
 * dropped when events replaced them: they are no longer read, backed up or restored, but never deleted.
 */
export const DATA_KEYS = ['cntrProducts', 'cntrProductHistory', 'cntrSales', 'cntrEventCosts', 'cntrLiveEvent', 'cntrEvents', 'cntrSettings', 'cntrCategories', 'cntrStockProducts', 'cntrStockProductHistory', 'cntrStockBundles'];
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

/** The category update for a stored map: the three new values and the renamed products, or null when there is nothing to do. */
export function categoryUpdate(stored: Map<string, string>) {
  if (stored.has('cntrCategories')) return null;
  const read = (key: string): unknown[] | null => {
    try {
      const value: unknown = JSON.parse(stored.get(key) ?? '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return null; // damaged: never overwrite it with a list built without it
    }
  };
  const lists = ['cntrProducts', 'cntrProductHistory', 'cntrStockProducts', 'cntrStockProductHistory', 'cntrStockBundles'].map(read);
  if (lists.some((list) => list === null) || !lists.slice(0, 4).some((list) => list!.length)) return null;
  const [products, history, stockProducts, stockHistory, bundles] = lists as never[][];
  const out = migrateToCategories({ products, history, stockProducts, stockHistory, bundles });
  const values = new Map([
    ['cntrCategories', JSON.stringify(out.categories)],
    ['cntrProducts', JSON.stringify(out.products)],
    ['cntrProductHistory', JSON.stringify(out.history)],
  ]);
  return { values, renamed: out.renamed };
}

export const updatedValues = (stored: Map<string, string>): Map<string, string> | null => categoryUpdate(stored)?.values ?? null;

/**
 * The categories to use after load: stored ones plus a Simple one for any type without one, and General. `save` only when
 * `cntrCategories` is stored: while it is missing (the update skipped a damaged list) writing it would stop the update for good.
 */
export function loadedCategories(stored: Map<string, string>, products: Product[]) {
  const raw = stored.get('cntrCategories');
  let list: Category[] = [];
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(value)) list = value as Category[];
  } catch {
    // damaged: storage keeps a copy aside when it reads it
  }
  // General always exists, so a fresh install can add a product at once.
  const categories = repairCategories(list, products);
  if (!categories.some((category) => category.name.toLowerCase() === GENERAL.toLowerCase())) categories.push({ name: GENERAL, counting: 'simple', pricing: 'product' });
  return { categories, save: raw !== undefined && categories.length > list.length };
}

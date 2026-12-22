// Backup files: build, validate and turn into CSV. Type-only imports, so Node can test it directly.
import { MAX_WEIGHT } from './gacha.ts';
import { isBundle } from './bundle.ts';
import { applyCategoryPrice, GENERAL, repairCategories } from './categories.ts';
import { splitDays, withLinkedCosts } from './events.ts';
import { categoryUpdate, DATA_KEYS, updateBlocked } from './migrate.ts'; // explicit extension so `node --test` can load it
import type { Category, EventCost, Product, SaleRecord } from './types.ts';
import { t } from './i18n.ts';

export const BACKUP_APP = 'CNTR';
export const BACKUP_FORMAT = 1;
// Backups are compact JSON (about 160 bytes a sale): 200 MB is over a million sales, and still stops a wrong, huge file.
export const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  /** Stored values by storage key, parsed (not strings) so the file is readable. */
  data: Record<string, unknown>;
}

export interface BackupSummary {
  exportedAt: string;
  sales: number;
  events: number;
  products: number;
}

export type ParsedBackup = { ok: true; values: Map<string, string>; summary: BackupSummary } | { ok: false; error: string };

/** Builds a backup from the stored JSON strings. Unparseable values are kept as strings rather than dropped. */
export function buildBackup(stored: Map<string, string>, now = new Date(), keys = DATA_KEYS): BackupFile {
  const data: Record<string, unknown> = {};
  for (const key of keys) {
    const value = stored.get(key);
    if (value === undefined) continue;
    try {
      data[key] = JSON.parse(value);
    } catch {
      data[key] = value;
    }
  }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now.toISOString(), data };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const isString = (value: unknown) => typeof value === 'string';
/** The name fields cap at this length too (index.html maxlength), so a backup of real data always fits. */
export const MAX_NAME = 1000;
// A huge name in a hand-made backup would only slow the phone down; real names are far shorter.
const isName = (value: unknown) => isString(value) && (value as string).length <= MAX_NAME;

// What the app itself makes: a shrunk WebP (JPEG from older versions), far under this length.
const isPicture = (value: unknown) => isString(value) && /^data:image\/(jpeg|webp)[;,]/.test(value as string) && (value as string).length <= 200_000;

function checkProduct(item: unknown) {
  // `payments` is optional (older backups have none): 1 or 2 method names.
  const payments = isObject(item) ? item.payments : undefined;
  const paymentsOk = payments === undefined || (Array.isArray(payments) && payments.length >= 1 && payments.length <= 2 && payments.every(isName));
  return isObject(item) && (item.id === undefined || isName(item.id)) && isName(item.name) && isNumber(item.price) && isNumber(item.cost) && isName(item.color) && paymentsOk && (item.group === undefined || isName(item.group)) && (item.image === undefined || isPicture(item.image))
    && [item.gacha, item.wheelSized, item.showOdds].every((flag) => flag === undefined || typeof flag === 'boolean') && (item.grandPrize === undefined || typeof item.grandPrize === 'boolean') && (item.weight === undefined || (Number.isInteger(item.weight) && (item.weight as number) >= 0 && (item.weight as number) <= MAX_WEIGHT))
    && (item.prizes === undefined || (Array.isArray(item.prizes) && item.prizes.every((prize) => isObject(prize) && (isName(prize.productId) || isName(prize.category)) && Number.isInteger(prize.weight) && (prize.weight as number) >= 1 && (prize.weight as number) <= MAX_WEIGHT && (prize.grand === undefined || typeof prize.grand === 'boolean'))))
    && (item.type === undefined || isName(item.type)) && (item.stock === undefined || (Number.isInteger(item.stock) && (item.stock as number) >= 0));
}

function checkSale(item: unknown) {
  return isObject(item) && isName(item.product) && (item.productId === undefined || isName(item.productId)) && isNumber(item.price) && isNumber(item.cost) && (item.bundleId === undefined || isName(item.bundleId)) && (item.gachaId === undefined || isName(item.gachaId)) && (item.stockTaken === undefined || typeof item.stockTaken === 'boolean') && isName(item.payment) && isString(item.timestamp) && !Number.isNaN(Date.parse(item.timestamp as string));
}

function checkBundle(item: unknown) {
  return isObject(item) && isName(item.type) && isNumber(item.size) && isNumber(item.price) && isBundle(item.size as number, item.price as number);
}

function checkSizePrice(bundle: unknown) {
  return isObject(bundle) && isNumber(bundle.size) && isNumber(bundle.price) && isBundle(bundle.size as number, bundle.price as number);
}

function checkCategory(item: unknown) {
  const { bundle, bundles } = isObject(item) ? item : ({} as Record<string, unknown>);
  const bundleOk = (bundle === undefined || checkSizePrice(bundle)) && (bundles === undefined || (Array.isArray(bundles) && bundles.length <= 20 && bundles.every(checkSizePrice) && new Set(bundles.map((one) => (one as { size: number }).size)).size === bundles.length));
  return isObject(item) && isName(item.name) && (item.counting === 'simple' || item.counting === 'stock') && (item.pricing === 'category' || item.pricing === 'product') && (item.price === undefined || isNumber(item.price)) && (item.cost === undefined || isNumber(item.cost)) && (item.default === undefined || item.default === true) && (item.color === undefined || /^#[0-9a-f]{6}$/i.test(String(item.color))) && bundleOk;
}

// shortcut: the label is English only (no i18n key yet); add one when the Category screen brings its copy (Task 4).
const CATEGORIES_LABEL = 'Categories';

function checkCategories(value: unknown): string | null {
  const problem = checkList(value, checkCategory, CATEGORIES_LABEL);
  if (problem) return problem;
  const names = (value as Category[]).map((category) => category.name.toLowerCase());
  const repeat = names.findIndex((name, i) => names.indexOf(name) !== i);
  return repeat >= 0 ? t('backup.badItem', { label: CATEGORIES_LABEL, n: repeat + 1 }) : null;
}

function checkCost(item: unknown) {
  // `productIds` is optional (older backups have none): the ids of the products the expense pays for.
  const ids = isObject(item) ? item.productIds : undefined;
  const idsOk = ids === undefined || (Array.isArray(ids) && ids.length <= 1000 && ids.every(isName));
  return isObject(item) && isName(item.id) && isName(item.name) && isNumber(item.amount) && idsOk;
}

/** Returns the first problem in `list`, or null. */
function checkList(list: unknown, check: (item: unknown) => boolean, label: string): string | null {
  if (!Array.isArray(list)) return t('backup.notList', { label });
  const bad = list.findIndex((item) => !check(item));
  return bad >= 0 ? t('backup.badItem', { label, n: bad + 1 }) : null;
}

const isDateString = (value: unknown) => isString(value) && !Number.isNaN(Date.parse(value as string));

function checkLiveEvent(value: unknown): string | null {
  const ok = isObject(value) && isString(value.id) && isDateString(value.startedAt) && (value.name === null || isName(value.name)) && Array.isArray(value.dayBreaks) && value.dayBreaks.every(isDateString);
  return ok ? null : t('backup.badLive');
}

function checkEvent(event: unknown, index: number): string | null {
  const label = t('backup.event', { n: index + 1 });
  if (!isObject(event) || !isString(event.id) || !isName(event.name) || !isDateString(event.startedAt) || !isDateString(event.endedAt) || !Array.isArray(event.dayBreaks) || !event.dayBreaks.every(isDateString)) {
    return t('backup.damaged', { label });
  }
  return checkList(event.products, checkProduct, t('backup.eventProducts', { label })) ?? checkList(event.sales, checkSale, t('backup.eventSales', { label })) ?? checkList(event.expenses, checkCost, t('backup.eventExpenses', { label }));
}

const CHECKS: Record<string, (value: unknown) => string | null> = {
  cntrProducts: (value) => checkList(value, checkProduct, t('products')),
  cntrProductHistory: (value) => checkList(value, checkProduct, t('backup.productHistory')),
  cntrCategories: checkCategories,
  cntrPictures: (value) => (isObject(value) && Object.values(value as object).every(isPicture) ? null : t('backup.damaged', { label: t('products') })),
  cntrStockProducts: (value) => checkList(value, checkProduct, t('products')),
  cntrStockProductHistory: (value) => checkList(value, checkProduct, t('backup.productHistory')),
  cntrStockBundles: (value) => checkList(value, checkBundle, t('bundle.title')),
  cntrSales: (value) => checkList(value, checkSale, t('sales')),
  cntrEventCosts: (value) => checkList(value, checkCost, t('expenses')),
  cntrLiveEvent: checkLiveEvent,
  cntrEvents: (value) => (Array.isArray(value) ? value.map(checkEvent).find(Boolean) ?? null : t('backup.eventsNotList')),
  cntrSettings: (value) => (isObject(value) ? null : t('backup.badSettings')),
};

/** Validates a backup file completely before anything is changed. On success returns the values to store. */
export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: t('backup.tooLarge') };
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: t('backup.notJson') };
  }
  if (!isObject(file) || file.app !== BACKUP_APP || !isObject(file.data)) return { ok: false, error: t('backup.notCntr') };
  if (file.format !== BACKUP_FORMAT) return { ok: false, error: t('backup.newer') };

  const data = file.data;
  const values = new Map<string, string>();
  for (const key of DATA_KEYS) {
    if (!(key in data)) continue;
    const problem = CHECKS[key](data[key]);
    if (problem) return { ok: false, error: t('backup.damagedFile', { problem }) };
    values.set(key, JSON.stringify(data[key]));
  }

  const count = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]).length : 0);
  return {
    ok: true,
    values,
    summary: { exportedAt: isString(file.exportedAt) ? (file.exportedAt as string) : '', sales: count('cntrSales'), events: count('cntrEvents'), products: count('cntrProductHistory') || count('cntrProducts') },
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
// The phone's own time, as the app shows it (ISO would be UTC: hours off, and early sales on the day before).
const localTime = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const csvCell = (value: string | number) => {
  // A name starting like a formula would run as one in Excel or Sheets; a leading ' makes it plain text.
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Every recorded sale (the live event, then past events) as CSV, with day numbers. Starts with a BOM so Excel reads UTF-8. */
export function salesCsv(backup: BackupFile): string {
  type StoredSale = Omit<SaleRecord, 'timestamp'> & { timestamp: string };
  type StoredEvent = { name: string | null; dayBreaks: string[]; sales: StoredSale[]; expenses?: EventCost[]; products?: Product[] };
  const rows: (string | number)[][] = [['Event', 'Day', 'Time', 'Product', 'Payment', 'Price', 'Cost']];
  const list = <T>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);
  // Cost as the reports count it: 0 for products a linked expense of the same event pays for.
  const add = (name: string, dayBreaks: string[], sales: StoredSale[], expenses: unknown, products: unknown) => {
    const revived = sales.map((sale) => ({ ...sale, timestamp: new Date(sale.timestamp) }));
    const days = splitDays(withLinkedCosts(revived, list<EventCost>(expenses), list<Product>(products)), dayBreaks);
    days.forEach((day, index) => {
      for (const sale of day) rows.push([name, index + 1, localTime(sale.timestamp), sale.product, sale.payment, sale.price, sale.cost]);
    });
  };
  const live = isObject(backup.data.cntrLiveEvent) ? (backup.data.cntrLiveEvent as StoredEvent) : null;
  if (Array.isArray(backup.data.cntrSales)) add(live?.name || 'Current event', live?.dayBreaks ?? [], backup.data.cntrSales as StoredSale[], backup.data.cntrEventCosts, ['cntrProducts', 'cntrProductHistory', 'cntrStockProducts', 'cntrStockProductHistory'].flatMap((key) => list<Product>(backup.data[key])));
  const events = Array.isArray(backup.data.cntrEvents) ? (backup.data.cntrEvents as StoredEvent[]) : [];
  for (const event of events) add(event.name ?? '', event.dayBreaks, event.sales, event.expenses, event.products);
  return '﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/**
 * Adds a backup's products to the ones already here. A name already here (any case) is kept as it is. A product whose
 * category is missing brings it (from the file, else Simple); an existing category keeps its settings, a Simple one
 * drops the stock number, and a One-price one sets the price. An old backup is first moved to categories the way the update does it. Returns the changed
 * stored values, how many products are new, and how many categories are new.
 */
export function importProducts(stored: Map<string, string>, file: Map<string, string>, newId: () => string) {
  const list = <T>(from: Map<string, string>, key: string): T[] => {
    const value: unknown = JSON.parse(from.get(key) ?? '[]');
    return Array.isArray(value) ? (value as T[]) : [];
  };
  const lower = (text?: string) => (text ?? '').toLowerCase();
  // An old file (two lists per mode) becomes one list plus categories; a new one already is.
  const moved = categoryUpdate(file)?.values ?? file;
  // The file's pictures ride on its products; the next product save here files them under cntrPictures.
  const pictures = Object.assign(Object.create(null), JSON.parse(file.get('cntrPictures') ?? '{}')) as Record<string, string>;
  const withPicture = (product: Product) => (product.id && pictures[product.id] ? { ...product, image: pictures[product.id] } : product);
  const fileActive = list<Product>(moved, 'cntrProducts').map(withPicture);
  const fileHistory = list<Product>(moved, 'cntrProductHistory').map(withPicture);
  const fileCategories = repairCategories(list<Category>(moved, 'cntrCategories'), [...fileActive, ...fileHistory]);
  const active = list<Product>(stored, 'cntrProducts');
  const history = list<Product>(stored, 'cntrProductHistory');
  const categories = repairCategories(list<Category>(stored, 'cntrCategories'), history);
  const storedCount = categories.length;
  const names = new Set([...active, ...history].map((product) => lower(product.name)));
  const ids = new Set([...active, ...history].map((product) => product.id));
  const onCounter = new Set(fileActive.map((product) => lower(product.name)));
  const categoryFor = (name: string) => categories.find((category) => lower(category.name) === lower(name));
  let added = 0;
  // A prize names its product by id: one already here under another id keeps its place in a capsule.
  const ownId = new Map([...active, ...history].map((product) => [lower(product.name), product.id]));
  const renamed = new Map<string, string>();
  const imported: Product[] = [];
  for (const incoming of [...fileActive, ...fileHistory]) {
    const own = ownId.get(lower(incoming.name));
    if (own && incoming.id) renamed.set(incoming.id, own);
    if (names.has(lower(incoming.name))) continue;
    names.add(lower(incoming.name));
    const type = incoming.type || GENERAL;
    let category = categoryFor(type);
    // A category stored before the import sets the price when it has one price; one the import brings keeps the file's prices.
    const here = category !== undefined && categories.indexOf(category) < storedCount;
    if (!category) {
      category = { ...(fileCategories.find((item) => lower(item.name) === lower(type)) as Category) };
      categories.push(category);
    }
    // A group shares one colour and payments: a variant joining a group that is here takes them.
    const mate = history.find((product) => incoming.group && lower(product.group) === lower(incoming.group) && lower(product.type) === lower(incoming.type));
    const joined: Product = { ...incoming, ...(mate && { color: mate.color, payments: mate.payments }) };
    const product = here ? applyCategoryPrice([joined], category)[0] : joined;
    if (category.counting === 'simple') delete product.stock;
    if (!product.id || ids.has(product.id)) product.id = newId();
    ids.add(product.id);
    ownId.set(lower(product.name), product.id);
    if (incoming.id) renamed.set(incoming.id, product.id);
    imported.push(product);
    history.push(product);
    if (onCounter.has(lower(product.name))) active.push({ ...product });
    added++;
  }
  for (const product of [...imported, ...active]) {
    if (product.prizes && imported.some((item) => item.id === product.id)) product.prizes = product.prizes.map((prize) => (prize.productId ? { ...prize, productId: renamed.get(prize.productId) ?? prize.productId } : prize));
  }
  const changes = new Map<string, string>();
  if (added) {
    changes.set('cntrProducts', JSON.stringify(active));
    changes.set('cntrProductHistory', JSON.stringify(history));
  }
  // A list still waiting for the category update is damaged: writing categories would stop the update for good.
  if (!updateBlocked(stored) && (added || categories.length > storedCount)) changes.set('cntrCategories', JSON.stringify(categories));
  return { changes, added, categories: categories.length - storedCount };
}

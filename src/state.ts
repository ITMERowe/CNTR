// App state and the rules for changing it. No DOM access here: screens read from `state`
// and call these functions, then re-render.
import { splitPrice, undoTarget } from './bundle';
import { generateUUID } from './data';
import { breakTime, crossesBreakEven, defaultEventName, saleTime, snapshotProducts, splitDays, todaySales } from './events';
import * as storage from './storage';
import { loadedCategories } from './migrate';
import { isStock } from './categories';
import { hasCents } from './money';
import { changeStock } from './stock';
import type { Category, EventCost, LiveEventMeta, PastEvent, Product, SaleRecord } from './types';

// Filled by initState() once storage has loaded.
export const state = {
  /** Active products (tiles on the sales screen). */
  products: [] as Product[],
  /** Every product ever created, including deactivated ones. */
  productHistory: [] as Product[],
  /** Every category, in the seller's order. */
  categories: [] as Category[],
  /** The live event's sales, all days. */
  sales: [] as SaleRecord[],
  /** The live event's expenses. */
  eventCosts: [] as EventCost[],
  /** The live event's name and day breaks. */
  liveEvent: null as unknown as LiveEventMeta,
  /** Finished events, oldest first. */
  pastEvents: [] as PastEvent[],
};

function newLiveEvent(startedAt: string): LiveEventMeta {
  return { id: generateUUID(), name: null, startedAt, dayBreaks: [] };
}

/** Loads the state from storage; call once, after initStorage(). `created`: the live event was just created. Products the category update renamed: storage.loadRenamedNotice(). */
export async function initState() {
  await storage.runCategoryUpdate();
  state.sales = storage.loadSales();
  state.eventCosts = storage.loadEventCosts();
  state.pastEvents = storage.loadPastEvents();
  const live = storage.loadLiveEvent();
  if (live) {
    state.liveEvent = live;
  } else {
    // First launch with events: the current sales and expenses become the live event.
    const first = state.sales.reduce<Date | null>((min, sale) => (!min || sale.timestamp < min ? sale.timestamp : min), null);
    state.liveEvent = newLiveEvent((first ?? new Date()).toISOString());
    storage.saveLiveEvent(state.liveEvent);
  }
  loadProductLists();
  storage.loadCategories(); // a damaged value is copied aside and the seller told, before anything can save over it
  const { categories, save } = loadedCategories(storage.storedValues([storage.CATEGORIES_KEY]), state.productHistory);
  state.categories = categories;
  if (save) storage.saveCategories(categories);
  return { created: !live };
}

/** The one product list, from storage. */
function loadProductLists() {
  state.products = storage.loadProducts();
  state.productHistory = storage.loadProductHistory();
  syncProductState();
  if (assignProductIds()) storeProducts();
  // Pictures still riding on their products (an import, older data) are filed now: a stock sale saves the lists without them.
  else storage.addPictures(everyProduct());
}

/** Both lists and their pictures, in one batch. */
function saveProductLists() {
  storage.saveProducts(state.products);
  storage.saveProductHistory(state.productHistory);
}

function storeProducts() {
  saveProductLists();
  storage.savePictures(everyProduct());
}

/** Once per old picture: JPEGs stored by earlier versions become WebP. Never drops one; a failure leaves it as it was. */
export async function compressOldPictures(toWebp: (picture: string) => Promise<string>) {
  const old = new Set(everyProduct().flatMap((product) => (product.id && product.image?.startsWith('data:image/jpeg') ? [product.image] : [])));
  if (!old.size) return;
  const next = new Map<string, string>();
  for (const picture of old) next.set(picture, await toWebp(picture));
  // Looked up again: saving while this ran replaces the product objects.
  for (const product of everyProduct()) if (product.image) product.image = next.get(product.image) ?? product.image;
  storage.addPictures(everyProduct());
}

/** Active products, then history. */
export const everyProduct = () => [...state.products, ...state.productHistory];

/** Adds to a product's stock (negative for a sale) and saves it. A Simple category's kept number is left alone. Returns whether stock changed. */
export function addStock(id: string | undefined, delta: number) {
  const product = everyProduct().find((item) => item.id === id);
  if (!product || !isStock(state.categories, product)) return false;
  if (!changeStock([state.products, state.productHistory], id, delta)) return false;
  saveProductLists(); // not the pictures: stock never changes one, and rebuilding them would slow the tap
  return true;
}

/** Keeps the last entry for each product name. */
function dedupeByName(list: Product[]) {
  const byName = new Map<string, Product>();
  for (const product of list) byName.set(product.name, { ...product });
  return [...byName.values()];
}

/** Dedupes products and history, and makes sure every active product is also in history. */
function syncProductState() {
  const { products, productHistory } = state;
  const uniqueProducts = dedupeByName(products);
  const uniqueHistory = dedupeByName(productHistory);
  const activeNames = new Set(uniqueProducts.map((product) => product.name));
  const historyNames = new Set(uniqueHistory.map((product) => product.name));
  const mergedHistory = [
    ...uniqueHistory.filter((product) => activeNames.has(product.name)),
    ...uniqueHistory.filter((product) => !activeNames.has(product.name)),
    ...uniqueProducts.filter((product) => !historyNames.has(product.name)).map((product) => ({ ...product })),
  ];

  products.splice(0, products.length, ...uniqueProducts);
  productHistory.splice(0, productHistory.length, ...mergedHistory);
}

/** Gives products from before ids one; an active product shares its history entry's id. Returns true if any changed. */
function assignProductIds() {
  let changed = false;
  for (const product of state.productHistory) {
    if (product.id) continue;
    product.id = generateUUID();
    changed = true;
  }
  for (const product of state.products) {
    const id = state.productHistory.find((item) => item.name === product.name)?.id;
    if (product.id === id) continue;
    product.id = id;
    changed = true;
  }
  return changed;
}

export function saveProducts() {
  syncProductState();
  storage.saveProducts(state.products);
  storage.savePictures(everyProduct());
}

export function saveProductHistory() {
  state.productHistory.splice(0, state.productHistory.length, ...dedupeByName(state.productHistory));
  storage.saveProductHistory(state.productHistory);
  storage.savePictures(everyProduct());
}

export function saveSales() {
  storage.saveSales(state.sales);
}

export function saveEventCosts() {
  storage.saveEventCosts(state.eventCosts);
}

export function productColor(name: string) {
  return everyProduct().find((product) => product.name === name)?.color ?? '';
}

/** Renames a product's live sales. A new price or cost applies only to sales made after it: a sale keeps what it was sold for. */
export function renameSales(oldName: string, product: Product) {
  for (const sale of state.sales) {
    // By id, so a deleted product's sales never follow a new product with its name; older sales have no id.
    if (sale.productId ? sale.productId !== product.id : sale.product !== oldName) continue;
    sale.product = product.name;
  }
}

/** Removes a product from history, the counter and the live sales. */
export function deleteProduct(name: string) {
  const keep = <T>(list: T[], predicate: (item: T) => boolean) => list.splice(0, list.length, ...list.filter(predicate));
  keep(state.productHistory, (product) => product.name !== name);
  keep(state.products, (product) => product.name !== name);
  // Its sales stay: reports must not change when a product is renamed, split or retired.
  saveProductHistory();
  saveProducts();
}

/** The time for a sale made now, starting a new day first if the "new day when the date changes" setting says so. */
function startSale() {
  const now = new Date();
  const today = todayLiveSales();
  const last = today[today.length - 1];
  const newDay = storage.loadSettings().newDayOnDateChange && last !== undefined && new Date(last.timestamp).toDateString() !== now.toDateString();
  if (newDay) {
    state.liveEvent = { ...state.liveEvent, dayBreaks: [...state.liveEvent.dayBreaks, breakTime(now, state.sales, state.liveEvent.dayBreaks)] };
    storage.saveLiveEvent(state.liveEvent);
  }
  return { newDay, timestamp: saleTime(now, state.liveEvent.dayBreaks) };
}

/** True once per event: the `added` sales just recorded took it out of deficit. */
export function claimBreakEven(added: number) {
  if (state.liveEvent.brokeEven || !crossesBreakEven(state.sales, added, state.eventCosts, everyProduct())) return false;
  state.liveEvent = { ...state.liveEvent, brokeEven: true };
  storage.saveLiveEvent(state.liveEvent);
  return true;
}

/** Records a sale. Returns true if it started a new day. */
export function recordSale(product: Product, payment: string) {
  const { newDay, timestamp } = startSale();
  state.sales.push({ product: product.name, productId: product.id, price: product.price, cost: product.cost, payment, timestamp, stockTaken: addStock(product.id, -1) });
  saveSales();
  return newDay;
}

/** A capsule pull: what was won is sold at the pull's price, with its own cost and stock. Returns true if it started a new day. */
export function recordCapsule(capsule: Product, won: Product, payment: string) {
  const { newDay, timestamp } = startSale();
  state.sales.push({ product: won.name, productId: won.id, price: capsule.price, cost: won.cost, payment, timestamp, gachaId: capsule.id, stockTaken: addStock(won.id, -1) });
  saveSales();
  return newDay;
}

/** Records a bundle: one sale per pick at its part of `price`. Returns true if it started a new day. */
export function recordBundle(picks: Product[], price: number, payment: string) {
  const { newDay, timestamp } = startSale();
  const shares = splitPrice(price, picks.length, hasCents(storage.loadSettings().currency));
  const bundleId = generateUUID();
  picks.forEach((product, i) => state.sales.push({ product: product.name, productId: product.id, price: shares[i], cost: product.cost, payment, timestamp, bundleId, stockTaken: addStock(product.id, -1) }));
  saveSales();
  return newDay;
}

/** The sales a minus would remove now (never one from an ended day): none, one, or a whole bundle. */
/** The tile a sale belongs to: a capsule pull counts (and is undone) on the capsule, not on what it won. */
export const tileName = (sale: SaleRecord) => (sale.gachaId && state.products.find((product) => product.id === sale.gachaId)?.name) || sale.product;

function undoSales(productName: string, payment: string) {
  const today = todayLiveSales();
  const target = undoTarget(today, productName, payment, tileName);
  if (!target) return [];
  return target.bundleId ? today.filter((sale) => sale.bundleId === target.bundleId) : [target];
}

export const undoSize = (productName: string, payment: string) => undoSales(productName, payment).length;

/** Removes them and returns their stock. Returns how many were removed. */
export function removeLastSale(productName: string, payment: string) {
  const gone = new Set(undoSales(productName, payment));
  if (!gone.size) return 0;
  state.sales.splice(0, state.sales.length, ...state.sales.filter((sale) => !gone.has(sale)));
  saveSales();
  // Sales from before `stockTaken` give their stock back: most of them took it.
  for (const sale of gone) if (sale.stockTaken !== false) addStock(sale.productId, 1);
  return gone.size;
}

// ---- Live event ----

export function liveEventName() {
  return state.liveEvent.name ?? defaultEventName(state.sales, new Date());
}

/** The live sales after the last End day: what the Sell tab shows. */
export function todayLiveSales() {
  return todaySales(state.sales, state.liveEvent.dayBreaks);
}

/** Number of days so far (1 until End day is pressed). */
export function liveDayCount() {
  return state.liveEvent.dayBreaks.length + 1;
}

export function renameLiveEvent(nextName: string) {
  const name = nextName.trim();
  if (!name) return false;
  state.liveEvent = { ...state.liveEvent, name };
  storage.saveLiveEvent(state.liveEvent);
  return true;
}

/** Freezes today as a finished day. Returns false (nothing changed) if today has no sales. */
export function endDay() {
  if (!todayLiveSales().length) return false;
  state.liveEvent = { ...state.liveEvent, dayBreaks: [...state.liveEvent.dayBreaks, breakTime(new Date(), state.sales, state.liveEvent.dayBreaks)] };
  storage.saveLiveEvent(state.liveEvent);
  return true;
}

/** Moves the live event to History and starts a fresh one. All four keys are saved in the same tick. */
export function endEvent(nextName: string): PastEvent {
  const now = new Date().toISOString();
  // A trailing break with no sales after it would show an empty last day; drop it.
  const days = splitDays(state.sales, state.liveEvent.dayBreaks);
  const dayBreaks = days[days.length - 1].length ? state.liveEvent.dayBreaks : state.liveEvent.dayBreaks.slice(0, -1);
  // Starts at its first sale: the live event was created when the previous one ended, maybe weeks earlier.
  const firstSale = state.sales.reduce<Date | null>((min, sale) => (!min || sale.timestamp < min ? sale.timestamp : min), null);
  const event: PastEvent = {
    id: state.liveEvent.id,
    name: nextName.trim() || liveEventName(),
    startedAt: firstSale ? firstSale.toISOString() : state.liveEvent.startedAt,
    endedAt: now,
    dayBreaks,
    // No pictures in past events: they are for picking while selling.
    products: snapshotProducts(state.sales, state.productHistory).map(({ image, ...product }) => product),
    sales: state.sales.map((sale) => ({ ...sale })),
    expenses: state.eventCosts.map((cost) => ({ ...cost })),
  };
  state.pastEvents = [...state.pastEvents, event];
  state.sales.length = 0;
  state.eventCosts.length = 0;
  state.liveEvent = newLiveEvent(now);
  storage.savePastEvents(state.pastEvents);
  storage.saveSales(state.sales);
  storage.saveEventCosts(state.eventCosts);
  storage.saveLiveEvent(state.liveEvent);
  return event;
}

/** An expense record; `productIds` only when it is linked to products, so unlinked data stays as before. */
export const expenseRecord = (id: string, name: string, amount: number, productIds: string[]): EventCost => ({ id, name, amount, ...(productIds.length ? { productIds } : {}) });

export function addExpense(name: string, amount: number, productIds: string[]) {
  state.eventCosts.push(expenseRecord(generateUUID(), name, amount, productIds));
  saveEventCosts();
}

export function updateExpense(id: string, name: string, amount: number, productIds: string[]) {
  const index = state.eventCosts.findIndex((item) => item.id === id);
  if (index < 0) return;
  state.eventCosts[index] = expenseRecord(id, name, amount, productIds);
  saveEventCosts();
}

export function removeExpense(id: string) {
  const index = state.eventCosts.findIndex((cost) => cost.id === id);
  if (index < 0) return;
  state.eventCosts.splice(index, 1);
  saveEventCosts();
}

// ---- Past events ----

export function findPastEvent(id: string) {
  return state.pastEvents.find((event) => event.id === id);
}

/** Saves an edited copy of a past event in place of the stored one. */
export function replacePastEvent(edited: PastEvent) {
  if (!findPastEvent(edited.id)) return false;
  state.pastEvents = state.pastEvents.map((event) => (event.id === edited.id ? edited : event));
  storage.savePastEvents(state.pastEvents);
  return true;
}

export function deletePastEvent(id: string) {
  const remaining = state.pastEvents.filter((event) => event.id !== id);
  if (remaining.length === state.pastEvents.length) return false;
  state.pastEvents = remaining;
  storage.savePastEvents(state.pastEvents);
  return true;
}

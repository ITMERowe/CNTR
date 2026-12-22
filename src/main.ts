import '@fontsource-variable/plus-jakarta-sans';
import './style.css';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { h, render as renderView } from 'preact';
import { generateUUID } from './data';
import { splitDays } from './events';
import { bundlesOf, sharedPayments, stockLeft, undoTarget } from './bundle';
import { GENERAL, inCategory, isStock, repairCategories } from './categories';
import { fmt, formatInputNumber, parseCurrencyInput, chipInk } from './formatters';
import { version as packageVersion } from '../package.json';
import { buildBackup, importProducts, parseBackup, salesCsv } from './backup';
import { DATA_KEYS, DROPPED_KEYS } from './migrate';
import { pickTextFile, saveAutoBackup, saveDayBackup, saveFile, saveSafetyCopy } from './files';
import { adjustCount, eventSummary, lastSaleAt } from './events';
import { feedback } from './feedback';
import { celebrateBreakEven } from './ui/celebrate';
import { closeWheel, initGachaWheel, openWheel } from './ui/gachaWheel';
import { capsulePool, spinPool } from './gacha';
import { closeCapsule, initCapsule, openCapsule } from './ui/capsule';
import { initUpdateNotice } from './update';
import {
  addExpense,
  everyProduct,
  addStock,
  expenseRecord,
  deletePastEvent,
  endDay,
  endEvent,
  findPastEvent,
  initState,
  liveDayCount,
  liveEventName,
  productColor,
  claimBreakEven,
  recordBundle,
  recordCapsule,
  tileName,
  recordSale,
  removeExpense,
  removeLastSale,
  undoSize,
  renameLiveEvent,
  replacePastEvent,
  saveProducts,
  state,
  todayLiveSales,
  updateExpense,
  compressOldPictures,
} from './state';
import {
  clearRenamedNotice,
  endTutorialData,
  initStorage,
  loadLastBackup,
  loadRenamedNotice,
  loadSettings,
  markTutorialOffered,
  onStorageProblem,
  replaceAllData,
  saveLastBackup,
  saveSettings,
  startTutorialData,
  storedValues,
  tutorialActive,
  tutorialOffered,
  errorText,
  fileStamp,
} from './storage';
import { practiceData, runTour, TOUR_SESSION_KEY, TOUR_STEPS, tourRunning } from './tutorial';
import { initialLanguage, language, locale, setLanguage, t, tn, translateStatic, type Lang } from './i18n';
import { applyTheme, revealTheme } from './theme';
import type { AppSettings, Currency, PastEvent, Product } from './types';
import {
  activeScreenId,
  closeSellMenu,
  closeSheet,
  el,
  getProductListOrder,
  lockBodyScroll,
  openConfirmModal,
  openScreen,
  openSheet,
  showMessage,
  showToast, wireHold,
  unlockBodyScroll,
  updateHeaderActions,
  wireSheetFade,
} from './ui/dom';
import { closeColorPicker } from './ui/colorPicker';
import { hydrateIcons } from './ui/icons';
import { editProductByName, guardProductEditor, initProductEditor, openProductEditor } from './ui/productEditor';
import { allCategories, guardCategoryEditor, initCategoryEditor, openCategoryEditor } from './ui/categoryEditor';
import { groupKey, groupTiles, searchTiles, variantLabel } from './groups';
import { soldOut, stockView, tilePlace } from './stock';
import { initTileDrag } from './ui/tileDrag';
import { initMasonry } from './ui/masonry';
import { initSwitches } from './ui/switches';
import { CompareView } from './views/Compare';
import { EventScreen } from './views/EventScreen';
import { EventChecklist, EventList, ProductChecklist, ProductList, RecentSales } from './views/Lists';
import { FREE_PAYMENT, paymentClass, productPayments } from './payments';
import { toWebp } from './pictures';
import { SalesGrid, type TapPulse } from './views/SalesGrid';
import { VariantList } from './views/VariantList';
import { SalesHero } from './views/SalesHero';

// ---- Sales counter ----

/** The last counter change, so only that counter animates. */
let pulse: TapPulse | null = null;
let pulseId = 0;
const isNative = Capacitor.isNativePlatform();

/** The bundle being picked on Sell; never stored. */
let picking: { type: string; size: number; picks: Product[] } | null = null;
// The bar vanishes on payment: a double tap must not land on the tile that was under it.
let paidAt = 0;

function announceBreakEven() {
  showToast(t('toast.breakEven'));
  celebrateBreakEven();
}

/** A half of an ungrouped tile: a capsule opens its machine, anything else is sold. */
function tapTile(product: Product, payment: string) {
  if (!product.prizes) return addSale(product, payment);
  let newDay = false;
  openCapsule({
    name: product.name,
    // The payment tapped, so it can be checked before the machine is.
    price: `${product.price ? fmt(product.price) : t('price.free')} · ${payment}`,
    pool: () => capsulePool(product, state.products, stockOut),
    // Saved as the machine starts, so closing the app mid-pull loses nothing.
    onWin: (won) => {
      newDay = recordCapsule(product, won, payment);
      pulse = { product: product.name, payment, direction: 'up', id: ++pulseId };
      feedback('sale');
    },
    onDone: (sold) => {
      if (!sold) return;
      const even = claimBreakEven(1);
      if (even) feedback('breakeven');
      render();
      if (even) announceBreakEven();
      else if (newDay) showToast(t('toast.newDay', { day: liveDayCount() }));
    },
  });
}

function addSale(product: Product, payment: string) {
  const newDay = recordSale(product, payment);
  pulse = { product: product.name, payment, direction: 'up', id: ++pulseId };
  const even = claimBreakEven(1);
  feedback(even ? 'breakeven' : 'sale');
  render();
  if (even) announceBreakEven();
  else if (newDay) showToast(t('toast.newDay', { day: liveDayCount() }));
  else showToast(`${product.name} · ${payment}`, 900);
}

/** A Gacha half: the wheel, then the sale of what it lands on. */
function spinGacha(pool: Product[], payment: string) {
  let newDay = false;
  openWheel({
    pool,
    title: [pool[0].group, payment, pool[0].price ? fmt(pool[0].price) : t('price.free')].join(' · '),
    // Saved at once, so closing the app mid-spin loses nothing; the screen catches up when the result is closed.
    onSpin: (winner) => {
      newDay = recordSale(winner, winner.price === 0 ? FREE_PAYMENT : payment);
      pulse = { product: winner.name, payment, direction: 'up', id: ++pulseId };
      feedback('sale');
    },
    onDone: () => {
      const even = claimBreakEven(1);
      if (even) feedback('breakeven');
      render();
      if (even) announceBreakEven();
      else if (newDay) showToast(t('toast.newDay', { day: liveDayCount() }));
    },
  });
}

function undoSale(product: Product, payment: string) {
  const size = undoSize(product.name, payment);
  if (size > 1) askRemoveBundle(size, () => removeSale(product, payment));
  else removeSale(product, payment);
}

function askRemoveBundle(count: number, remove: () => void) {
  openConfirmModal(t('bundle.undoMessage', { count }), t('bundle.remove'), remove, { title: t('bundle.undoTitle') });
}

function removeSale(product: Product, payment: string) {
  const removed = removeLastSale(product.name, payment);
  if (!removed) {
    feedback('warn');
    showToast(t('toast.nothingToUndo'));
    return;
  }
  pulse = { product: product.name, payment, direction: 'down', id: ++pulseId };
  feedback('undo');
  render();
  showToast(removed > 1 ? t('bundle.undone') : t('toast.removedOne', { name: product.name }));
}

/** The picked category's bundles; ones kept on a category that became Simple stay hidden. */
function activeBundles() {
  const category = allCategories().find((item) => item.name.toLowerCase() === stockView.type.toLowerCase());
  return category?.counting === 'stock' ? bundlesOf(category) : [];
}

/** The bundle being picked. */
const activeBundle = () => activeBundles().find((bundle) => bundle.size === picking?.size);

/** One row of pills, one per bundle; at most one is pressed. */
function renderBundlePills() {
  const bundles = activeBundles();
  const wrap = el.bundleSwitches;
  wrap.hidden = !bundles.length;
  const label = wrap.firstElementChild!;
  label.textContent = t('bundle.title');
  while (wrap.children.length > bundles.length + 1) wrap.lastElementChild!.remove();
  while (wrap.children.length < bundles.length + 1) wrap.append(Object.assign(document.createElement('button'), { type: 'button', className: 'type-chip' }));
  bundles.forEach((bundle, i) => {
    const chip = wrap.children[i + 1] as HTMLElement;
    chip.dataset.size = String(bundle.size);
    chip.textContent = `${bundle.size} · ${fmt(bundle.price)}`;
    chip.setAttribute('aria-label', t('bundle.switch', { size: bundle.size, price: fmt(bundle.price) }));
    chip.setAttribute('aria-pressed', String(picking?.size === bundle.size));
  });
  fadeChips(wrap);
}

/** Stock behaviour (sold out, restock) only for products of Stock categories. */
const stockOut = (product: Product) => isStock(state.categories, product) && soldOut(product);
/** A capsule is out when nothing it can win is left. */
const isOut = (product: Product): boolean => (product.prizes ? !capsulePool(product, state.products, stockOut).length : stockOut(product));

/** When the pick bar last closed: it covers the category chips and tab bar, so a double tap on Pay must not land its second tap on either. */
let pickBarClosedAt = 0;

/** Call before the grid re-renders: each tile then shrinks or grows from where it was into its new place. */
function reflowTiles() {
  const tiles = () => [...el.grid.querySelectorAll<HTMLElement>(':scope > .tile')];
  // Same-named products (search) keep their order, so each name holds a queue of places.
  const before = new Map<string | undefined, DOMRect[]>();
  for (const tile of tiles()) before.set(tile.dataset.product, [...(before.get(tile.dataset.product) ?? []), tile.getBoundingClientRect()]);
  const play = () => {
    for (const tile of tiles()) {
      const from = before.get(tile.dataset.product)?.shift();
      tile.getAnimations().forEach((animation) => animation.cancel()); // a quick second toggle: measure the real place
      const to = tile.getBoundingClientRect();
      if (!to.width) continue; // another tab is showing
      const start = from?.width
        ? { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, transformOrigin: '0 0' }
        : { opacity: 0 };
      tile.animate([start, { transformOrigin: '0 0' }], { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); // --dur-liquid, --ease-out
    }
  };
  // Two microtasks then a frame: after masonry has placed the new tiles, before they are painted.
  queueMicrotask(() => queueMicrotask(() => requestAnimationFrame(play)));
}

/** Shows the switches and the pick bar; drops picks once their type is no longer on screen. */
function renderBundle() {
  let bundle = activeBundle();
  const wasPicking = !el.bundleBar.hidden; // paying and Cancel clear `picking` before this runs
  if (picking && (!bundle || picking.type !== stockView.type || picking.picks.length > bundle.size)) picking = null;
  if (picking) {
    // Saving the list replaces the product objects: follow them by id, and drop everything if a pick changed or is gone.
    const now = picking.picks.map((pick) => state.products.find((item) => item.id === pick.id && item.price === pick.price && String(item.payments) === String(pick.payments)));
    if (now.every((item) => item !== undefined)) picking.picks = now as Product[];
    else picking = null;
  }
  if (!picking) bundle = undefined;
  renderBundlePills();
  if (wasPicking && !picking) pickBarClosedAt = Date.now();
  // Before anything below changes the layout: the tiles' old places are read here.
  if (wasPicking !== Boolean(picking) && !reducedMotion()) reflowTiles();
  el.bundleBar.hidden = !picking;
  document.body.classList.toggle('is-picking', Boolean(picking));
  // A closing bar keeps its content while it slides away.
  if (!picking || !bundle) return;
  const button = (className: string, text: string, onTap: () => void, label?: string) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = text;
    if (label) node.setAttribute('aria-label', label);
    node.addEventListener('click', onTap);
    return node;
  };
  const row = (className: string, ...children: Node[]) => {
    const node = document.createElement('div');
    node.className = className;
    node.append(...children);
    return node;
  };
  const { picks } = picking;
  const text = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, textContent: string) => Object.assign(document.createElement(tag), { className, textContent });
  const progress = text('span', 'bundle-count', t('bundle.progress', { count: picks.length, size: bundle.size }));
  progress.setAttribute('role', 'status');
  // One segment per item; a big bundle gets a single filling bar.
  const bar = row('bundle-progress', ...Array.from({ length: bundle.size > 8 ? 1 : bundle.size }, (_, i) => text('i', bundle.size <= 8 && i < picks.length ? 'is-on' : '', '')));
  if (bundle.size > 8) bar.style.setProperty('--filled', `${(100 * picks.length) / bundle.size}%`);
  // One row per product, so repeats don't crowd the sheet.
  const list = row('bundle-picks', ...[...new Set(picks)].map((product) => {
    const count = picks.filter((item) => item === product).length;
    const thumb = text('span', 'bundle-thumb', '');
    thumb.style.background = product.color;
    if (product.image) thumb.append(Object.assign(document.createElement('img'), { src: product.image, alt: '' }));
    const name = text('span', 'bundle-pick-name', product.group || product.name);
    if (product.group) name.append(text('small', '', variantLabel(product)));
    const remove = button('bundle-pick-x', '×', () => dropPick(picks.lastIndexOf(product)), t('bundle.drop', { name: product.name }));
    return row('bundle-pick', thumb, name, ...(count > 1 ? [text('span', 'bundle-times', `×${count}`)] : []), remove);
  }));
  const full = picks.length === bundle.size;
  el.bundleBar.replaceChildren(
    row('bundle-bar-head', row('bundle-title', text('strong', '', t('bundle.of', { size: bundle.size })), progress), button('btn btn-secondary', t('cancel'), () => setPicking(null))),
    bar,
    ...(picks.length ? [list] : []),
    row('bundle-total', text('span', '', full ? t('bundle.total') : t('bundle.more', { n: bundle.size - picks.length })), text('strong', '', fmt(bundle.price))),
    ...(full ? [row('bundle-pay', ...sharedPayments(picks).map((payment) => button(`btn btn-secondary pay-dot ${paymentClass(payment)}`, payment, () => payBundle(payment))))] : []),
  );
  // The grid gets that much scroll room, so its last tiles can come above the sheet.
  el.bundleBar.parentElement!.style.setProperty('--bar-h', `${el.bundleBar.offsetHeight}px`);
}

function setPicking(size: number | null) {
  picking = size ? { type: stockView.type, size, picks: [] } : null;
  feedback('step');
  render();
}

function dropPick(index: number) {
  if (index >= 0) picking?.picks.splice(index, 1);
  feedback('step');
  render();
}

function pick(product: Product) {
  if (product.prizes) return showToast(t('gacha.noBundle'));
  const bundle = activeBundle();
  if (!picking || !bundle || picking.picks.length >= bundle.size) return;
  const refuse = (message: string) => {
    feedback('warn');
    showToast(message);
  };
  if (!stockLeft(picking.picks, product)) return refuse(t('bundle.noStock', { name: product.name }));
  if (!sharedPayments([...picking.picks, product]).length) return refuse(t('bundle.noMethod'));
  picking.picks.push(product);
  feedback('step');
  render();
}

function payBundle(payment: string) {
  const bundle = activeBundle();
  if (!picking || !bundle || picking.picks.length !== bundle.size) return;
  // Cleared first, so a second tap finds nothing to pay.
  const { picks } = picking;
  picking = null;
  paidAt = Date.now();
  const newDay = recordBundle(picks, bundle.price, payment);
  pulse = null;
  const even = claimBreakEven(picks.length);
  feedback(even ? 'breakeven' : 'sale');
  render();
  if (even) return announceBreakEven();
  showToast(newDay ? t('toast.newDay', { day: liveDayCount() }) : t('bundle.sold', { payment }));
}

function pickCounts() {
  const counts = new Map<string, number>();
  for (const product of picking?.picks ?? []) counts.set(product.name, (counts.get(product.name) ?? 0) + 1);
  return counts;
}

/** Today's counts per product and payment (the Sell tab starts from zero after End day). */
function salesCounts() {
  const counts = new Map<string, number>();
  for (const sale of todayLiveSales()) {
    const key = `${sale.payment}\u0000${tileName(sale)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Best-sellers order, frozen while Sell is on screen so a tile never moves from under a thumb mid-rush. */
let sellOrder: string[] | null = null;
// By id, so renaming a product while the order is frozen keeps its tile in place.
const sortKey = (product: Product) => product.id ?? product.name;

/** The tiles in Sell's order: the hand-made order, or best sellers today first (ties keep the hand-made order). */
function sellProducts() {
  const { autoSort, soldOutLast } = loadSettings();
  if (!autoSort && !soldOutLast) return state.products;
  if (!sellOrder || activeScreenId() !== 'salesScreen') {
    const sold = new Map<string, number>();
    for (const sale of todayLiveSales()) sold.set(tileName(sale), (sold.get(tileName(sale)) ?? 0) + 1);
    // A group sorts by its variants' units together, and stays one tile.
    const units = (tile: Product[]) => tile.reduce((sum, product) => sum + (sold.get(product.name) ?? 0), 0);
    // A group is sold out only when every variant is.
    const gone = (tile: Product[]) => Number(soldOutLast && tile.every(isOut));
    sellOrder = groupTiles(state.products).sort((a, b) => gone(a) - gone(b) || (autoSort ? units(b) - units(a) : 0)).flat().map(sortKey);
  }
  const order = sellOrder;
  const rank = (product: Product) => {
    const i = order.indexOf(sortKey(product));
    return i < 0 ? order.length : i;
  };
  return [...state.products].sort((a, b) => rank(a) - rank(b));
}

/** Drag-and-drop on Sell: moves the tile holding the product (a group moves whole) to tile `to` in the hand-made order. */
function moveProduct(name: string, to: number) {
  const tiles = groupTiles(state.products);
  // With sold-out tiles shown last, `to` counts the shown order: find the tile standing there in the hand-made one.
  const target = groupTiles(sellProducts())[to]?.[0];
  const order = tilePlace(tiles, name, target ? tiles.findIndex((tile) => tile.includes(target)) : to);
  sellOrder = null;
  state.products.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  saveProducts();
  render();
}

// ---- Rendering ----

/** The past event open in History, and its unsaved edit copy while editing. */
let viewingId: string | null = null;
/** Where a past event's Back goes: History, or the new live event right after End event. */
let pastEventBack = 'historyScreen';
let draft: PastEvent | null = null;

/** The group whose variant sheet is open, and the payment half that opened it. */
let choosing: { key: string; payment: string } | null = null;

const methodsOf = (product: Product) => (product.price === 0 ? [FREE_PAYMENT] : productPayments(product));
const soldWith = (product: Product, payment: string) => (picking ? (pickCounts().get(product.name) ?? 0) : (salesCounts().get(`${product.price === 0 ? FREE_PAYMENT : payment}\u0000${product.name}`) ?? 0));
const choices = (key: string, payment: string) => state.products.filter((product) => groupKey(product) === key && (picking !== null || product.price === 0 || methodsOf(product).includes(payment)));

function chooseVariant(members: Product[], payment: string, mode: 'add' | 'undo') {
  const key = groupKey(members[0]);
  if (mode === 'undo') return undoInGroup(key, payment);
  if (members[0].gacha) {
    // A bundle pick would let the prize be chosen.
    if (picking) return showToast(t('gacha.noBundle'));
    const pool = spinPool(members, isOut);
    // Nothing left to win: the variant sheet, to restock.
    if (pool.length) return spinGacha(pool, payment);
  }
  choosing = { key, payment };
  el.variantTitle.textContent = [members[0].group, picking ? '' : payment].filter(Boolean).join(' · ');
  renderVariants();
  openSheet(el.variantOverlay);
}

/** A group's − takes back its most recent sale with that payment (or pick), at once; the toast names it. */
function undoInGroup(key: string, payment: string) {
  if (picking) return dropPick(picking.picks.map(groupKey).lastIndexOf(key));
  const members = state.products.filter((product) => groupKey(product) === key);
  const sale = [...todayLiveSales()].reverse().find((item) => item.payment === payment && members.some((product) => product.name === tileName(item)));
  const product = members.find((item) => item.name === sale?.product);
  if (product) undoSale(product, payment);
}

function renderVariants() {
  if (!choosing) return;
  const { key, payment } = choosing;
  el.variantOverlay.classList.toggle('is-compact', loadSettings().compactTiles);
  renderView(h(VariantList, { members: choices(key, payment), count: (product: Product) => soldWith(product, payment), isOut, stocked: (product: Product) => isStock(state.categories, product), picking: picking !== null, onChoose: pickVariant }), el.variantList);
}

function closeVariants() {
  choosing = null;
  closeSheet(el.variantOverlay);
}

function pickVariant(product: Product) {
  if (!choosing) return;
  const { payment } = choosing;
  closeVariants();
  if (picking) pick(product);
  else if (isOut(product)) openRestock(product);
  else addSale(product, product.price === 0 ? FREE_PAYMENT : payment);
}

function render() {
  const today = todayLiveSales();
  const { revenue, productProfit: profit } = eventSummary(today, state.eventCosts, everyProduct());
  renderView(h(SalesHero, { revenue, profit, count: today.length }), el.stats);
  // Before the grid: the chips pick the type the bundle belongs to.
  const ordered = sellProducts();
  let shown = renderTypeChips(ordered);
  renderBundle();
  // A search looks in every category, so the category and bundle rows step aside.
  const query = searchQuery();
  if (query) {
    shown = searchTiles(ordered, query);
    el.typeChips.hidden = el.bundleSwitches.hidden = true;
  }
  el.grid.hidden = !!query && !shown.length;
  el.searchNone.hidden = !el.grid.hidden;
  renderView(
    h(SalesGrid, {
      products: shown,
      withType: !!query,
      picking: picking ? { counts: pickCounts(), onPick: pick, onUnpick: (product: Product) => dropPick(picking!.picks.map((item) => item.id).lastIndexOf(product.id)) } : undefined,
      counts: salesCounts(),
      pulse,
      onAdd: tapTile,
      onUndo: undoSale,
      onEdit: (product: Product) => openProductEditor(state.products.indexOf(product)),
      onChoose: chooseVariant,
      onAddProduct: () => openProductEditor(-1),
      onRestock: (product: Product) => (product.prizes ? showToast(t('stock.soldOut')) : openRestock(product)),
      isOut,
      stocked: (product: Product) => isStock(state.categories, product),
    }),
    el.grid,
  );
  el.grid.classList.toggle('is-compact', loadSettings().compactTiles);
  renderOtherScreen();
  updateHeaderActions();
}

const searchQuery = () => (el.sellSearch.hidden ? '' : el.sellSearchInput.value.trim());

function setSearch(open: boolean) {
  if (open && picking) setPicking(null);
  el.sellSearch.hidden = !open;
  el.sellSearchBtn.setAttribute('aria-expanded', String(open));
  el.sellSearchInput.value = '';
  render();
  if (open) el.sellSearchInput.focus();
}

/** The other screens are drawn only while shown (and again when opened). */
function renderOtherScreen() {
  const screen = activeScreenId();
  if (screen === 'eventScreen') renderView(
    h(EventScreen, {
      name: liveEventName(),
      sales: state.sales,
      dayBreaks: state.liveEvent.dayBreaks,
      expenses: state.eventCosts,
      categories: state.categories,
      products: state.products,
      // Hidden products too, so a linked expense still covers their sales.
      costProducts: everyProduct(),
      colorFor: productColor,
      live: true,
      onRename: () => openNameSheet('rename-live'),
      onAddExpense: () => openExpenseModal(null),
      onEditExpense: (id: string) => openExpenseModal(id),
      onDeleteExpense: deleteExpense,
      onEndDay: confirmEndDay,
      onEndEvent: () => openNameSheet('end-event'),
      onGoToSell: () => goTo('salesScreen'),
    }),
    el.eventReport,
  );
  if (screen === 'historyScreen') {
    renderView(h(RecentSales, { sales: state.sales.slice(-8).reverse(), colorFor: productColor }), el.historyRecentSales);
    renderView(h(EventList, { events: state.pastEvents, onOpen: openPastEvent, onMore: openAllEvents }), el.pastEventList);
    el.compareEventsBtn.hidden = state.pastEvents.length < 2;
  }
  if (screen === 'pastEventScreen') renderPastEvent();
  if (screen === 'productHistoryScreen') renderProductList();
}

/** The open past event: read-only, or its edit copy with count steppers while editing. */
function renderPastEvent() {
  const stored = viewingId ? findPastEvent(viewingId) : undefined;
  const event = draft ?? stored;
  el.pastEventEditBar.hidden = !draft;
  document.body.classList.toggle('is-editing-event', Boolean(draft));
  el.pastEventEditBtn.hidden = el.pastEventDeleteBtn.hidden = el.pastEventBackBtn.hidden = Boolean(draft);
  if (!event) {
    renderView(null, el.pastEventCard);
    return;
  }
  // The name shows (and wraps) just below; a long name would be cut off in the one-line title.
  el.pastEventTitle.textContent = draft ? t('edit_event') : t('past_event');
  // Coloured from the event's own snapshot: a product may since have been renamed or deleted.
  const snapshotColor = (name: string) => event.products.find((product) => product.name === name)?.color || productColor(name);
  renderView(
    h(EventScreen, {
      name: event.name,
      sales: event.sales,
      dayBreaks: event.dayBreaks,
      expenses: event.expenses,
      products: event.products,
      categories: state.categories,
      colorFor: snapshotColor,
      key: event.id,
      live: false,
      dates: { startedAt: event.startedAt, endedAt: lastSaleAt(event) },
      ...(draft
        ? {
            onRename: () => openNameSheet('rename-draft'),
            onAddExpense: () => openExpenseModal(null),
            onEditExpense: (id: string) => openExpenseModal(id),
            onDeleteExpense: deleteExpense,
            edit: { onAdjust: adjustDraft },
          }
        : {}),
    }),
    el.pastEventCard,
  );
}

function fadeChips(row: HTMLElement) {
  row.classList.toggle('is-more-left', row.scrollLeft > 1);
  row.classList.toggle('is-more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
}
for (const row of [el.typeChips, el.bundleSwitches]) {
  row.addEventListener('scroll', () => fadeChips(row), { passive: true });
  new ResizeObserver(() => fadeChips(row)).observe(row);
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Slides the colour from chip `from` to chip `to`, and the tiles in from the side of the new chip. */
function blendChip(from: number, to: number) {
  const [a, b] = [el.typeChips.children[from], el.typeChips.children[to]] as (HTMLElement | undefined)[];
  if (!a || !b || from === to || reducedMotion()) return;
  const timing = { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }; // --dur-2, --ease-out
  el.grid.animate([{ opacity: 0.4, transform: `translateX(${to > from ? 16 : -16}px)` }, {}], timing);
  const ghost = Object.assign(document.createElement('i'), { className: 'chip-blend' });
  el.typeChips.querySelector('.chip-blend')?.remove();
  el.typeChips.append(ghost);
  b.classList.add('is-blending');
  Object.assign(ghost.style, { top: `${b.offsetTop}px`, height: `${b.offsetHeight}px` });
  // Like the tab bar's pill: the leading edge springs first, the other 70ms later, so it stretches, thins, then swells.
  const spring = getComputedStyle(document.documentElement).getPropertyValue('--ease-liquid');
  const liquid = { duration: 340, easing: CSS.supports('animation-timing-function', spring) ? spring : timing.easing, fill: 'both' as const }; // --dur-liquid
  const width = el.typeChips.clientWidth;
  const edge = (side: 'left' | 'right', chip: HTMLElement) => ({ [side]: `${side === 'left' ? chip.offsetLeft : width - chip.offsetLeft - chip.offsetWidth}px` });
  const moves = (['left', 'right'] as const).map((side) => ghost.animate([edge(side, a), edge(side, b)], { ...liquid, delay: (side === 'right') === to > from ? 0 : 70 }));
  ghost.animate([{ scale: '1 1' }, { scale: '1 0.78', offset: 0.35 }, { scale: '1 1.05', offset: 0.75 }, { scale: '1 1' }], { duration: 340, easing: timing.easing });
  ghost.animate([{ backgroundColor: a.style.getPropertyValue('--chip') }, { backgroundColor: b.style.getPropertyValue('--chip') }], liquid);
  b.animate([{ color: 'var(--text)' }, {}], timing); // the ink arrives with the fill
  const done = () => {
    ghost.remove();
    b.classList.remove('is-blending');
  };
  Promise.all(moves.map((move) => move.finished)).then(done, done);
}

/** The category chips above the tiles (hidden when there is one); returns the products of the chosen category. */
function renderTypeChips(products: Product[]) {
  const categories = allCategories();
  const types = categories.map((category) => category.name);
  const current = types.find((type) => type.toLowerCase() === stockView.type.toLowerCase());
  stockView.type = current ?? types[0] ?? GENERAL;
  el.typeChips.hidden = types.length < 2;
  // Rebuilding would drop a pill mid-slide (a sale re-renders): only when the chips changed.
  const drawn = JSON.stringify([stockView.type, ...categories.map((category) => [category.name, category.color])]);
  if (el.typeChips.dataset.drawn === drawn) return products.filter((product) => inCategory(product, stockView.type));
  el.typeChips.dataset.drawn = drawn;
  const focused = [...el.typeChips.children].indexOf(document.activeElement!);
  el.typeChips.replaceChildren(
    ...types.map((type, index) => {
      const chip = Object.assign(document.createElement('button'), { type: 'button', className: 'type-chip', textContent: type });
      chip.setAttribute('aria-pressed', String(type === stockView.type));
      const color = categories[index].color;
      chip.classList.add('has-color');
      chip.style.setProperty('--chip', color ?? 'var(--accent)');
      chip.style.setProperty('--chip-ink', color ? chipInk(color) : 'var(--on-accent)');
      chip.addEventListener('click', () => {
        if (Date.now() - pickBarClosedAt < 400) return;
        const from = types.indexOf(stockView.type);
        stockView.type = type;
        feedback('step');
        render();
        blendChip(from, index);
      });
      return chip;
    }),
  );
  if (focused >= 0) (el.typeChips.children[focused] as HTMLElement | undefined)?.focus();
  fadeChips(el.typeChips);
  return products.filter((product) => inCategory(product, stockView.type));
}

let restockId: string | undefined;

function openRestock(product: Product) {
  restockId = product.id;
  el.restockTitle.textContent = t('stock.restockTitle', { name: product.name });
  el.restockInput.value = '';
  el.restockAddBtn.disabled = true;
  openSheet(el.restockOverlay);
  el.restockInput.focus();
}

/** The typed amount, or 0 when it isn't a usable one (Add stays off). */
function restockAmount() {
  const text = el.restockInput.value.trim();
  return /^\d+$/.test(text) && Number(text) <= 1_000_000 ? Number(text) : 0;
}

function submitRestock() {
  const amount = restockAmount();
  if (!amount) return;
  addStock(restockId, amount);
  closeSheet(el.restockOverlay);
  feedback('success');
  render();
  showToast(t('toast.restocked', { count: amount }));
}

/** Re-renders after products, prices or currency changed. */
function productsChanged() {
  render();
}

// ---- Products screen ----

function renderProductList() {
  // While the Products screen is open keep its row order; new products are appended.
  const order = getProductListOrder();
  const history = state.productHistory;
  const ordered = order
    ? [
        ...order.map((name) => history.find((product) => product.name === name)).filter((product): product is Product => Boolean(product)),
        ...history.filter((product) => !order.includes(product.name)),
      ]
    : history;

  renderView(
    h(ProductList, {
      products: ordered,
      activeNames: new Set(state.products.map((product) => product.name)),
      categories: allCategories(),
      onEditCategory: openCategoryEditor,
      onEdit: editProductByName,
      stocked: (product: Product) => isStock(state.categories, product),
      onAdd: () => openProductEditor(-1),
    }),
    el.productHistoryList,
  );
}

// ---- Live event: End day / End event ----

function confirmEndDay() {
  const day = liveDayCount();
  openConfirmModal(
    t('endDay.message', { day }),
    t('endDay.button'),
    () =>
      void withAutoBackup(() => {
        if (endDay()) {
          feedback('success');
          showToast(t('toast.daySaved', { day }));
        }
        render();
      }, dayBackup),
    { title: t('endDay.title'), danger: false },
  );
}

function confirmEndEvent(name: string) {
  openConfirmModal(
    t('endEvent.message', { name }),
    t('endEvent.button'),
    () =>
      void withAutoBackup(() => {
        const ended = endEvent(name);
        render();
        feedback('success');
        showToast(t('toast.movedToHistory'));
        // Straight to its report, Highlights first (owner, 0.1.2); Back goes to the new live event.
        openPastEvent(ended.id, 'eventScreen');
      }),
    { title: t('endEvent.title'), danger: false },
  );
}

/** If the live event's last sale is over 3 days old, offers to end it before the next con's sales land in it. */
function checkStaleEvent() {
  const lastSale = state.sales.reduce<Date | null>((max, sale) => (!max || sale.timestamp > max ? sale.timestamp : max), null);
  if (!lastSale || Date.now() - lastSale.getTime() <= 3 * 24 * 60 * 60 * 1000) return;
  const name = liveEventName();
  openConfirmModal(
    t('staleEvent.message'),
    t('staleEvent.endIt'),
    () =>
      void withAutoBackup(() => {
        endEvent(name);
        render();
        feedback('success');
        showToast(t('toast.movedToHistory'));
      }),
    { title: t('staleEvent.title', { name }), danger: false, cancelLabel: t('staleEvent.sameEvent') },
  );
}

// ---- Past events ----

/** Every past event, in a sheet over History; picking one closes it. */
function openAllEvents() {
  const open = (id: string) => {
    closeSheet(el.pastEventsOverlay);
    openPastEvent(id);
  };
  renderView(h(EventList, { events: state.pastEvents, onOpen: open }), el.allEventsList);
  openSheet(el.pastEventsOverlay);
}

function openPastEvent(id: string, back = 'historyScreen') {
  if (!findPastEvent(id)) return;
  pastEventBack = back;
  viewingId = id;
  draft = null;
  goTo('pastEventScreen');
}

function closePastEvent() {
  viewingId = null;
  draft = null;
  goTo(pastEventBack);
}

/** A deep copy to edit; Save replaces the stored event, Cancel drops it. */
function startEditing() {
  const event = viewingId ? findPastEvent(viewingId) : undefined;
  if (!event) return;
  draft = {
    ...event,
    dayBreaks: [...event.dayBreaks],
    products: event.products.map((product) => ({ ...product })),
    sales: event.sales.map((sale) => ({ ...sale, timestamp: new Date(sale.timestamp) })),
    expenses: event.expenses.map((cost) => ({ ...cost })),
  };
  render();
}

/** True while a past-event save waits for its automatic backup; Save and Cancel are locked meanwhile. */
let saving = false;

function setSaving(on: boolean) {
  saving = on;
  el.pastEventSaveBtn.disabled = el.pastEventCancelBtn.disabled = on;
  el.pastEventSaveBtn.textContent = on ? t('saving') : t('save_changes');
}

function cancelEditing() {
  if (saving) return;
  draft = null;
  render();
}

/** Runs `leave` after dropping the edit copy; if it has unsaved changes, asks first (Keep editing / Discard). */
function leaveEditing(leave: () => void) {
  const stored = viewingId ? findPastEvent(viewingId) : undefined;
  if (!draft || saving || JSON.stringify(draft) === JSON.stringify(stored)) {
    if (!saving) draft = null;
    leave();
    return;
  }
  openConfirmModal(
    t('discard.message'),
    t('discard.button'),
    () => {
      draft = null;
      leave();
    },
    { title: t('discard.title'), cancelLabel: t('discard.keep') },
  );
}

async function saveEditing() {
  const edited = draft;
  if (!edited || saving) return;
  setSaving(true);
  try {
    await withAutoBackup(() => {
      if (replacePastEvent(edited)) {
        feedback('success');
        showToast(t('toast.eventUpdated'));
      }
      draft = null;
      render();
    });
  } finally {
    setSaving(false);
  }
}

function adjustDraft(day: number, product: string, payment: string, delta: 1 | -1) {
  if (!draft || saving) return; // the copy being saved is already taken; a later tap would be lost
  const apply = () => {
    if (!draft) return;
    draft = adjustCount(draft, day, product, payment, delta);
    feedback('step');
    render();
  };
  const target = delta === -1 ? undoTarget(splitDays(draft.sales, draft.dayBreaks)[day] ?? [], product, payment) : undefined;
  if (target?.bundleId) askRemoveBundle(draft.sales.filter((sale) => sale.bundleId === target.bundleId).length, apply);
  else apply();
}

/** Held: deletes at once (after the automatic backup). A keyboard or screen reader press asks first. */
function removePastEvent(ask: boolean) {
  const event = viewingId ? findPastEvent(viewingId) : undefined;
  if (!event) return;
  const remove = () =>
    void withAutoBackup(() => {
      if (deletePastEvent(event.id)) {
        feedback('remove');
        showToast(t('toast.eventDeleted'));
      }
      closePastEvent();
    });
  if (!ask) remove();
  else openConfirmModal(t('deleteEvent.message', { name: event.name }), t('delete'), remove, { title: t('deleteEvent.title') });
}

// ---- Name sheet: rename the live event, name it when ending, rename while editing ----

type NameSheetMode = 'rename-live' | 'end-event' | 'rename-draft';
let nameSheetMode: NameSheetMode = 'rename-live';

function updateSaveModalButton() {
  el.saveModalSaveBtn.disabled = el.saveModalInput.value.trim().length === 0;
}

function openNameSheet(mode: NameSheetMode) {
  nameSheetMode = mode;
  const ending = mode === 'end-event';
  el.saveModalTitle.textContent = ending ? t('endEvent.button') : t('rename_event');
  const noExpenses = ending && state.eventCosts.length === 0 ? ` ${t('endEvent.noExpenses')}` : '';
  el.saveModalText.textContent = (ending ? t('endEvent.nameText') : t('name_this_event_so_you_can_find_it_later')) + noExpenses;
  el.saveModalSaveBtn.textContent = ending ? t('next') : t('save');
  el.saveModalInput.value = mode === 'rename-draft' ? (draft?.name ?? '') : liveEventName();
  updateSaveModalButton();
  openSheet(el.saveModalOverlay);
  el.saveModalInput.focus();
}

function closeSaveModal() {
  el.saveModalInput.value = '';
  closeSheet(el.saveModalOverlay);
}

function submitSaveModal() {
  const name = el.saveModalInput.value.trim();
  if (!name) return;
  closeSaveModal();
  if (nameSheetMode === 'end-event') {
    confirmEndEvent(name);
    return;
  }
  if (nameSheetMode === 'rename-draft') {
    if (draft) draft = { ...draft, name };
  } else if (renameLiveEvent(name)) {
    showToast(t('toast.eventRenamed'));
  }
  render();
}

// ---- Expense dialog: the live event, or the past event being edited ----

let editingExpenseId: string | null = null;

const editingPastEvent = () => draft !== null && activeScreenId() === 'pastEventScreen';
const activeExpenses = () => (editingPastEvent() ? draft!.expenses : state.eventCosts);
/** The products an expense can be linked to: the counter's live, the event's snapshot when editing History. */
const linkableProducts = () => (editingPastEvent() ? draft!.products : state.products);

function updateExpenseButtonState() {
  const amount = parseCurrencyInput(el.eventCostAmount.value, loadSettings().currency);
  // 0 is a real amount (nothing paid this time, products still linked); an empty field is not.
  el.addCostBtn.disabled = !el.eventCostName.value.trim() || !el.eventCostAmount.value || !(amount >= 0);
}

/** Opens the expense dialog to add (`id` null) or edit an expense. */
function openExpenseModal(id: string | null) {
  const cost = id ? activeExpenses().find((item) => item.id === id) : null;
  if (id && !cost) return;
  editingExpenseId = cost?.id ?? null;
  el.expenseModalTitle.textContent = cost ? t('expense.edit') : t('add_expense');
  el.addCostBtn.textContent = cost ? t('save_changes') : t('add_expense');
  el.eventCostName.value = cost?.name ?? '';
  el.eventCostAmount.value = cost ? formatInputNumber(cost.amount, loadSettings().currency) : '';
  const products = linkableProducts();
  el.expenseProductsField.hidden = !products.length;
  renderView(h(ProductChecklist, { products, checked: cost?.productIds ?? [], categories: repairCategories(allCategories(), products) }), el.expenseProducts);
  // Most expenses aren't for products: the list stays folded unless this one already links some.
  el.expenseProductsBody.hidden = !(el.expenseProductsToggle.checked = !!cost?.productIds?.length);
  updateExpenseButtonState();
  openSheet(el.expenseModalOverlay);
  lockBodyScroll();
}

function closeExpenseModal() {
  editingExpenseId = null;
  closeSheet(el.expenseModalOverlay);
  unlockBodyScroll();
}

function submitExpense() {
  const name = el.eventCostName.value.trim();
  const amount = parseCurrencyInput(el.eventCostAmount.value, loadSettings().currency);
  if (!name || !el.eventCostAmount.value || !(amount >= 0)) return;
  // Ticked rows are indexes into the listed products; links to products no longer listed are kept.
  let products = linkableProducts();
  // A group's own box (value "on") is not a product: its variants' boxes carry the picks.
  // Switched off, the expense links nothing (earlier links included).
  const linking = el.expenseProductsToggle.checked;
  const ticked = new Set(linking ? checkedValues(el.expenseProducts).map(Number).filter(Number.isInteger) : []);
  if (editingPastEvent() && ticked.size) {
    // A snapshot from before ids gets them only when linked (saved with the edit): its sales' id, else a new one.
    products = products.map((product, index) => (product.id || !ticked.has(index) ? product : { ...product, id: draft!.sales.find((sale) => sale.product === product.name && sale.productId)?.productId ?? generateUUID() }));
    draft = { ...draft!, products };
  }
  const listed = new Set(products.map((product) => product.id));
  const previous = activeExpenses().find((cost) => cost.id === editingExpenseId)?.productIds ?? [];
  const productIds = !linking ? [] : [...previous.filter((id) => !listed.has(id)), ...products.filter((_, index) => ticked.has(index)).map((product) => product.id!)];
  if (editingPastEvent()) {
    const expenses = editingExpenseId
      ? draft!.expenses.map((cost) => (cost.id === editingExpenseId ? expenseRecord(cost.id, name, amount, productIds) : cost))
      : [...draft!.expenses, expenseRecord(generateUUID(), name, amount, productIds)];
    draft = { ...draft!, expenses };
  } else if (editingExpenseId) {
    updateExpense(editingExpenseId, name, amount, productIds);
  } else {
    addExpense(name, amount, productIds);
  }
  closeExpenseModal();
  render();
}

/** Held trash deletes at once; a keyboard or screen-reader press (`ask`) confirms in a dialog first. */
function deleteExpense(id: string, ask: boolean) {
  const cost = activeExpenses().find((item) => item.id === id);
  if (!cost) return;
  const remove = () => {
    if (editingPastEvent()) draft = { ...draft!, expenses: draft!.expenses.filter((item) => item.id !== id) };
    else removeExpense(id);
    feedback('remove');
    render();
  };
  if (!ask) remove();
  else openConfirmModal(t('expense.deleteText', { name: cost.name, amount: fmt(cost.amount) }), t('delete'), remove, { title: t('expense.delete') });
}

// ---- Compare dialog ----

let compareSelection: string[] = [];

function checkedValues(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:checked')].map((input) => input.value);
}

function openCompareModal() {
  renderView(h(EventChecklist, { events: state.pastEvents, checked: compareSelection }), el.compareModalList);
  el.compareModalConfirmBtn.disabled = checkedValues(el.compareModalList).length !== 2;
  openSheet(el.compareModalOverlay);
}

function closeCompareModal() {
  closeSheet(el.compareModalOverlay);
}

let compareRun = 0;

function confirmCompareSelection() {
  const checked = checkedValues(el.compareModalList);
  if (checked.length !== 2) {
    feedback('warn');
    showToast(t('toast.pickTwo'));
    return;
  }
  compareSelection = checked;
  closeCompareModal();
  // A new key each time, so every confirm starts fresh.
  renderView(h(CompareView, { key: ++compareRun, events: state.pastEvents, ids: checked }), el.compareEventCard);
  goTo('compareEventScreen');
}

// ---- Wiring (static markup, attached once) ----

function onClick(element: HTMLElement, handler: (event: MouseEvent) => void) {
  element.addEventListener('click', handler);
}

/** Closes a dialog when its dimmed backdrop (not the dialog itself) is clicked. */
function onBackdropClick(overlay: HTMLElement, close: () => void) {
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
}

function goTo(screenId: string) {
  openScreen(screenId);
  render();
}

function wireNavigation() {
  document.querySelectorAll<HTMLButtonElement>('.tabbar .tab').forEach((button) => {
    onClick(button, () => {
      if (Date.now() - pickBarClosedAt < 400) return;
      leaveEditing(() => guardProductEditor(() => guardCategoryEditor(() => goTo(button.dataset.tab ?? 'salesScreen'))));
    });
  });

  onClick(el.openAboutMenuBtn, () => goTo('aboutScreen'));
  onClick(el.aboutBackBtn, () => goTo('settingsScreen'));
  onClick(el.pastEventBackBtn, closePastEvent);
  onClick(el.pastEventEditBtn, startEditing);
  onClick(el.pastEventCancelBtn, cancelEditing);
  onClick(el.pastEventSaveBtn, saveEditing);
  wireHold(el.pastEventDeleteBtn, () => removePastEvent(false), () => removePastEvent(true));
  onClick(el.compareEventBackBtn, () => goTo('historyScreen'));
}

function wireHeader() {
  onClick(el.openProductEdit, () => openProductEditor(-1));
  onClick(el.productsAddBtn, () => openSheet(el.addOverlay));
  onClick(el.variantCloseBtn, closeVariants);
  onClick(el.pastEventsCloseBtn, () => closeSheet(el.pastEventsOverlay));
  onBackdropClick(el.pastEventsOverlay, () => closeSheet(el.pastEventsOverlay));
  el.variantOverlay.addEventListener('click', (event) => event.target === el.variantOverlay && closeVariants());
  onClick(el.addCloseBtn, () => closeSheet(el.addOverlay));
  onClick(el.addProductChoice, () => {
    closeSheet(el.addOverlay);
    openProductEditor(-1);
  });
  el.addOverlay.addEventListener('click', (event) => event.target === el.addOverlay && closeSheet(el.addOverlay));

  // Sell's ⋮ menu: Sort by best sellers, Compact tiles. Closes on a tap outside it, Escape or Android back.
  onClick(el.sellMenuBtn, () => {
    const open = el.sellMenu.hidden;
    el.sellMenu.hidden = !open;
    el.sellMenuBtn.setAttribute('aria-expanded', String(open));
  });
  // The tap that closes the menu does only that: it doesn't also sell on the tile under it.
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as Node;
      if (el.sellMenu.hidden || el.sellMenu.contains(target) || el.sellMenuBtn.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      closeSellMenu();
    },
    true,
  );
  document.addEventListener('keydown', (event) => event.key === 'Escape' && closeSellMenu());
  el.autoSortToggle.checked = loadSettings().autoSort;
  el.autoSortToggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), autoSort: el.autoSortToggle.checked });
    sellOrder = null; // sort now, while the menu is open, not on the next visit
    render();
  });
  el.soldOutLastToggle.checked = loadSettings().soldOutLast;
  el.soldOutLastToggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), soldOutLast: el.soldOutLastToggle.checked });
    sellOrder = null;
    render();
  });
  el.compactTilesToggle.checked = loadSettings().compactTiles;
  el.compactTilesToggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), compactTiles: el.compactTilesToggle.checked });
    render();
  });

  // Every grid tap (sale, minus, restock, pencil) right after a bundle is paid is the tail of a double tap.
  el.grid.addEventListener('click', (event) => Date.now() - paidAt < 400 && event.stopPropagation(), true);
  initTileDrag(el.grid, () => !loadSettings().autoSort && !picking && !searchQuery(), moveProduct);
  initMasonry(el.grid);
  initSwitches();
}

function wireSettings() {
  el.currencySelect.value = loadSettings().currency;
  el.compactMoneyToggle.checked = loadSettings().compactMoney;
  el.currencySelect.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), currency: el.currencySelect.value as Currency });
    productsChanged(); // tile prices are formatted in the tiles
  });
  el.compactMoneyToggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), compactMoney: el.compactMoneyToggle.checked });
    productsChanged();
  });
  el.newDayToggle.checked = loadSettings().newDayOnDateChange;
  el.newDayToggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), newDayOnDateChange: el.newDayToggle.checked });
  });
  el.languageSelect.value = loadSettings().language;
  el.languageSelect.addEventListener('change', () => {
    const language = el.languageSelect.value as Lang;
    saveSettings({ ...loadSettings(), language });
    // A dialog's text is set when it opens; close it so none stays in the old language.
    document.querySelectorAll<HTMLElement>('.sheet-overlay.open [id$="CloseBtn"]').forEach((button) => button.click());
    applyLanguage(language);
    updateLastBackupText();
    render();
  });
  el.themeToggle.checked = loadSettings().theme === 'dark';
  el.themeToggle.addEventListener('change', () => {
    const theme: AppSettings['theme'] = el.themeToggle.checked ? 'dark' : 'light';
    saveSettings({ ...loadSettings(), theme });
    revealTheme(theme, el.themeToggle.parentElement!);
    feedback('step');
  });
  el.soundToggle.checked = loadSettings().sound;
  el.soundToggle.addEventListener('change', () => {
    saveSettings({ ...loadSettings(), sound: el.soundToggle.checked });
    feedback('sale'); // a sample of what it sounds like (silent when just turned off)
  });
}

function wireDialogs() {
  // Restock
  el.bundleSwitches.addEventListener('click', (event) => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('.type-chip');
    if (chip) setPicking(chip.getAttribute('aria-pressed') === 'true' ? null : Number(chip.dataset.size));
  });
  document.addEventListener('screenchange', renderOtherScreen);
  document.addEventListener('screenchange', () => {
    if (picking && activeScreenId() !== 'salesScreen') setPicking(null);
    if (!el.sellSearch.hidden && activeScreenId() !== 'salesScreen') setSearch(false);
  });
  el.sellSearchBtn.addEventListener('click', () => setSearch(el.sellSearch.hidden));
  el.sellSearchInput.addEventListener('input', render);
  onClick(el.restockAddBtn, submitRestock);
  for (const button of [el.restockCancelBtn, el.restockCloseBtn]) onClick(button, () => closeSheet(el.restockOverlay));
  onBackdropClick(el.restockOverlay, () => closeSheet(el.restockOverlay));
  el.restockInput.addEventListener('input', () => {
    el.restockAddBtn.disabled = !restockAmount();
    el.restockInput.toggleAttribute('aria-invalid', Boolean(el.restockInput.value) && !restockAmount());
  });
  el.restockInput.addEventListener('keydown', (event) => event.key === 'Enter' && submitRestock());
  // Save / rename
  onClick(el.saveModalSaveBtn, submitSaveModal);
  onClick(el.saveModalCancelBtn, closeSaveModal);
  onClick(el.saveModalCloseBtn, closeSaveModal);
  onBackdropClick(el.saveModalOverlay, closeSaveModal);
  el.saveModalInput.addEventListener('input', updateSaveModalButton);
  el.saveModalInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!el.saveModalSaveBtn.disabled) submitSaveModal();
    }
  });

  // Expense
  el.eventCostName.addEventListener('input', updateExpenseButtonState);
  el.eventCostAmount.addEventListener('input', () => {
    el.eventCostAmount.value = formatInputNumber(el.eventCostAmount.value, loadSettings().currency);
    updateExpenseButtonState();
  });
  el.expenseProducts.addEventListener('change', () => feedback('step'));
  el.expenseProductsToggle.addEventListener('change', () => {
    el.expenseProductsBody.hidden = !el.expenseProductsToggle.checked;
    feedback('step');
  });
  onClick(el.addCostBtn, submitExpense);
  onClick(el.expenseModalCloseBtn, closeExpenseModal);
  onClick(el.expenseModalCancelBtn, closeExpenseModal);
  onBackdropClick(el.expenseModalOverlay, closeExpenseModal);

  // Compare
  onClick(el.compareEventsBtn, openCompareModal);
  onClick(el.compareModalConfirmBtn, confirmCompareSelection);
  onClick(el.compareModalCancelBtn, closeCompareModal);
  onClick(el.compareModalCloseBtn, closeCompareModal);
  onBackdropClick(el.compareModalOverlay, closeCompareModal);
  el.compareModalList.addEventListener('change', () => {
    const count = checkedValues(el.compareModalList).length;
    el.compareModalConfirmBtn.disabled = count !== 2;
    if (count === 2) confirmCompareSelection(); // compares as soon as the 2nd event is ticked; the button still works as a fallback
  });

  // Enter (the keyboard's arrow key) moves to the next field on the same screen or sheet; on the last one it closes
  // the keyboard. The key shows "next" or "done" to match. Inputs with their own Enter (event name) prevent this.
  const nextField = (input: HTMLInputElement) => {
    const fields = [...(input.closest('.sheet, .screen') ?? document).querySelectorAll<HTMLInputElement>('input[type="text"]')].filter((field) => field.getClientRects().length);
    return fields[fields.indexOf(input) + 1];
  };
  const isTextInput = (target: EventTarget | null): target is HTMLInputElement => target instanceof HTMLInputElement && target.type === 'text';
  document.addEventListener('focusin', (event) => {
    if (isTextInput(event.target)) event.target.enterKeyHint = nextField(event.target) ? 'next' : 'done';
  });
  // The keyboard shrinks the page only after a field is focused, which can leave that field under it: bring it back into view.
  window.addEventListener('resize', () => {
    const field = document.activeElement;
    if (isTextInput(field) || field instanceof HTMLTextAreaElement) field.scrollIntoView({ block: 'center' });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || !isTextInput(event.target)) return;
    event.preventDefault();
    const next = nextField(event.target);
    if (next) next.focus();
    else event.target.blur();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (el.variantOverlay.classList.contains('open')) closeVariants();
    if (document.querySelector('#prizeOverlay.open')) document.getElementById('prizeCloseBtn')!.click();
    if (document.querySelector('#gachaOverlay.open')) closeWheel();
    if (document.querySelector('#capsuleOverlay.open')) closeCapsule();
    if (el.pastEventsOverlay.classList.contains('open')) closeSheet(el.pastEventsOverlay);
    if (el.addOverlay.classList.contains('open')) closeSheet(el.addOverlay);
    if (el.saveModalOverlay.classList.contains('open')) closeSaveModal();
    if (el.compareModalOverlay.classList.contains('open')) closeCompareModal();
    if (el.restockOverlay.classList.contains('open')) closeSheet(el.restockOverlay);
    if (el.expenseModalOverlay.classList.contains('open')) closeExpenseModal();
    if (el.confirmModalOverlay.classList.contains('open')) el.confirmModalCloseBtn.click();
  });
}

/** Android back (button or gesture): close the top layer, else cancel an edit, else the screen's own back arrow, else go to Sell, else leave the app. */
function goBack() {
  if (tourRunning() || saving) return; // the tour is on rails (Quit tour is the way out); a save is finishing
  const sheet = document.querySelector('.sheet-overlay.open');
  const backBtn = document.querySelector<HTMLElement>('.screen.active .back-btn');
  if (!el.sellMenu.hidden) closeSellMenu();
  else if (el.colorPickerMenu.classList.contains('open')) closeColorPicker();
  else if (sheet) sheet.querySelector<HTMLElement>('[id$="CloseBtn"]')?.click();
  else if (!el.sellSearch.hidden && activeScreenId() === 'salesScreen') setSearch(false);
  else if (draft && activeScreenId() === 'pastEventScreen') leaveEditing(render);
  else if (backBtn?.offsetParent) backBtn.click();
  else if (activeScreenId() !== 'salesScreen') goTo('salesScreen');
  else App.minimizeApp();
}

// ---- Backup ----

const formatWhen = (iso: string) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function updateLastBackupText() {
  const last = loadLastBackup();
  el.lastBackupText.textContent = last ? formatWhen(last) : t('never');
}

/** Saves a file and reports where it went. Returns true if it was saved somewhere. */
async function exportFile(name: string, text: string, mime: string, what: string) {
  try {
    const saved = await saveFile(name, text, mime);
    if (!saved.location && !saved.shared) {
      feedback('warn');
      showMessage(t('export.notSaved', { what }), t('export.notSavedText'));
      return false;
    }
    feedback('success');
    showMessage(t('export.saved', { what }), saved.location ? t('export.savedTo', { location: saved.location, name }) : t('export.shared', { name }));
    return true;
  } catch (error) {
    feedback('warn');
    showMessage(t('export.failed', { what }), t('export.failedText', { error: errorText(error) }));
    return false;
  }
}

/** Backups and restores would mix practice data with real files and data, so they wait until the tour ends. */
function blockedByTutorial() {
  if (!tutorialActive()) return false;
  feedback('warn');
  showToast(t('toast.notInTutorial'));
  return true;
}

async function exportBackup() {
  if (blockedByTutorial()) return;
  const now = new Date();
  const ok = await exportFile(`cntr-backup-${fileStamp(now)}.json`, JSON.stringify(buildBackup(storedValues(), now)), 'application/json', t('backup'));
  if (ok) {
    saveLastBackup(now.toISOString());
    updateLastBackupText();
  }
}

function exportCsv() {
  if (blockedByTutorial()) return;
  const now = new Date();
  void exportFile(`cntr-sales-${fileStamp(now)}.csv`, salesCsv(buildBackup(storedValues(), now)), 'text/csv', t('export.salesCsv'));
}

/** Adds the products from a backup file; sales, events and settings stay. */
async function importFromBackup() {
  if (blockedByTutorial()) return;
  let text: string | null;
  try {
    text = await pickTextFile(el.restoreFileInput);
  } catch (error) {
    showMessage(t('restore.unreadable'), t('nothingChanged', { error: errorText(error) }));
    return;
  }
  if (text === null) return;
  const parsed = parseBackup(text);
  if (!parsed.ok) {
    showMessage(t('import.cannot'), parsed.error);
    return;
  }
  const { changes, added, categories } = importProducts(storedValues(), parsed.values, generateUUID);
  if (!added && !categories) {
    showMessage(t('import.title'), t('import.nothing'));
    return;
  }
  // What the file adds: products, categories, or both.
  const what = () => {
    if (!categories) return tn('count.product', added);
    if (!added) return tn('count.category', categories);
    return t('import.both', { products: tn('count.product', added), categories: tn('count.category', categories) });
  };
  openConfirmModal(
    t('import.message', { products: what() }),
    t('import.button'),
    () => {
      lockForReload(true);
      // One all-or-nothing write of everything, with the product lists swapped for the merged ones.
      replaceAllData(new Map([...storedValues(), ...changes])).then(
        () => location.reload(),
        (error) => {
          lockForReload(false);
          showMessage(t('import.cannot'), t('nothingChanged', { error: errorText(error) }));
        },
      );
    },
    { title: t('import.title') },
  );
}

async function restoreBackup() {
  if (blockedByTutorial()) return;
  let text: string | null;
  try {
    text = await pickTextFile(el.restoreFileInput);
  } catch (error) {
    showMessage(t('restore.unreadable'), t('nothingChanged', { error: errorText(error) }));
    return;
  }
  if (text === null) return;

  const parsed = parseBackup(text);
  if (!parsed.ok) {
    showMessage(t('restore.cannot'), parsed.error);
    return;
  }
  const { exportedAt, sales, events, products } = parsed.summary;
  const from = exportedAt ? t('restore.from', { date: formatWhen(exportedAt) }) : '';
  // Backups from before events (1.0.21 and older) have none: say History will be emptied, not just "0 past events".
  const emptiesHistory = events === 0 && state.pastEvents.length > 0 ? ` ${t('restore.emptiesHistory')}` : '';
  openConfirmModal(
    t('restore.message', { from, sales: tn('count.currentSale', sales), events: tn('count.pastEvent', events), products: tn('count.product', products) }) + emptiesHistory,
    t('restore.button'),
    () => void applyRestore(parsed.values),
    { title: t('restore.title') },
  );
}

async function applyRestore(values: Map<string, string>) {
  const now = new Date();
  try {
    await saveSafetyCopy(`cntr-before-restore-${fileStamp(now)}.json`, JSON.stringify(buildBackup(storedValues(), now)));
  } catch (error) {
    showMessage(t('restore.cancelled'), t('restore.cancelledText', { error: errorText(error) }));
    return;
  }
  // Backups from before 0.1 have no language; keep the current one instead of falling back to English.
  const settings = JSON.parse(values.get('cntrSettings') ?? '{}') as Partial<AppSettings>;
  if (!settings.language) values.set('cntrSettings', JSON.stringify({ ...settings, language: language() }));
  lockForReload(true);
  try {
    await replaceAllData(values);
  } catch (error) {
    lockForReload(false);
    showMessage(t('restore.failed'), t('restore.failedText', { error: errorText(error) }));
    return;
  }
  location.reload(); // start fresh from the restored data
}

/** Blocks taps from a data swap until its reload: a sale written in between would land in the wrong data. */
function lockForReload(locked: boolean) {
  document.body.inert = locked;
  document.body.style.pointerEvents = locked ? 'none' : ''; // older WebViews without `inert`
}

/** Writes an automatic backup on the phone (Documents/CNTR/auto). Throws if it could not be saved. */
async function autoBackup() {
  const now = new Date();
  await saveAutoBackup(`cntr-auto-${fileStamp(now)}.json`, JSON.stringify(buildBackup(storedValues(), now)));
}

/** Writes (replacing) the End day safety backup. Throws if it could not be saved. */
async function dayBackup() {
  await saveDayBackup(JSON.stringify(buildBackup(storedValues(), new Date())));
}

/** Once, when events replace saved reports: keep the old reports in an automatic backup, since exports no longer include them. */
async function backUpDroppedReports() {
  if (!DROPPED_KEYS.some((key) => storedValues(DROPPED_KEYS).has(key))) return;
  const now = new Date();
  const keys = [...DATA_KEYS, ...DROPPED_KEYS];
  try {
    await saveAutoBackup(`cntr-auto-${fileStamp(now)}-saved-reports.json`, JSON.stringify(buildBackup(storedValues(keys), now, keys)));
  } catch (error) {
    console.error('Could not back up the old saved reports', error); // they also stay in the database, untouched
  }
}

/** Runs a destructive `action` after a safety backup (`backup`, default the full timestamped one); if the backup fails, asks before going ahead. */
let backupRunning = false;

async function withAutoBackup(action: () => void, backup: () => Promise<void> = autoBackup) {
  if (tutorialActive()) {
    action(); // practice data: no backup files to pile up
    return;
  }
  // A second End event (or delete) confirmed while the first one's backup is still being written would run twice.
  if (backupRunning) {
    showToast(t('autoBackup.busy'));
    return;
  }
  backupRunning = true;
  try {
    await backup();
  } catch (error) {
    feedback('warn');
    openConfirmModal(t('autoBackup.failedText', { error: errorText(error) }), t('continue'), action, { title: t('autoBackup.failed') });
    return;
  } finally {
    backupRunning = false;
  }
  action();
}

function wireBackup() {
  updateLastBackupText();
  onClick(el.exportBackupBtn, () => void exportBackup());
  onClick(el.exportCsvBtn, exportCsv);
  onClick(el.restoreBackupBtn, () => void restoreBackup());
  onClick(el.importProductsBtn, () => void importFromBackup());
  onStorageProblem((message) => {
    el.storageAlert.hidden = !message;
    el.storageAlert.textContent = message ?? '';
  });
}

/** Switches every text on screen to `lang`; dynamic views follow on the next render(). */
function applyLanguage(lang: Lang) {
  setLanguage(lang);
  document.documentElement.lang = lang;
  translateStatic(document);
}

// ---- Tutorial ----

// The session marker says "starting" only for the launch right after Start tour; once the tour runs it says "running".
const TOUR_STARTING = 'starting';

const hasOwnData = () => state.productHistory.length > 0 || state.sales.length > 0 || state.pastEvents.length > 0;

async function startTutorial() {
  markTutorialOffered();
  lockForReload(true);
  try {
    await startTutorialData(practiceData(loadSettings().currency, storedValues().get('cntrSettings')));
  } catch (error) {
    lockForReload(false);
    feedback('warn');
    showMessage(t('tutorial.notStarted'), t('nothingChanged', { error: errorText(error) }));
    return;
  }
  sessionStorage.setItem(TOUR_SESSION_KEY, TOUR_STARTING);
  location.reload();
}

/**
 * Puts the real data back and reloads. If that fails, the app is blocked with a Try again screen: running on
 * practice data would put new sales there, and they would be dropped when the real data comes back.
 */
async function endTutorial() {
  sessionStorage.removeItem(TOUR_SESSION_KEY);
  lockForReload(true);
  try {
    await endTutorialData();
  } catch (error) {
    lockForReload(false);
    feedback('warn');
    showStartupError(t('tutorial.endFailed', { error: errorText(error) }));
    return;
  }
  location.reload();
}

function confirmStartTutorial() {
  if (tutorialActive()) return;
  if (!hasOwnData()) {
    void startTutorial();
    return;
  }
  openConfirmModal(t('tutorial.replayText'), t('tutorial.start'), () => void startTutorial(), {
    title: t('tutorial.replayTitle'),
    danger: false,
  });
}

/** First launch on an empty app: offer the tour once. */
function offerTutorial() {
  markTutorialOffered();
  openConfirmModal(t('tutorial.offerText'), t('tutorial.start'), () => void startTutorial(), {
    title: t('tutorial.offerTitle'),
    danger: false,
    cancelLabel: t('skip'),
  });
}

/** Shown instead of the app when its data cannot be loaded; the data is left untouched. */
function showStartupError(message: string) {
  const box = Object.assign(document.createElement('div'), { className: 'startup-error', role: 'alert' });
  const text = Object.assign(document.createElement('p'), { textContent: message });
  const retry = Object.assign(document.createElement('button'), { className: 'btn btn-primary', type: 'button', textContent: t('tryAgain') });
  retry.addEventListener('click', () => location.reload());
  box.append(text, retry);
  document.body.replaceChildren(box);
}

async function start() {
  if (isNative) {
    document.body.classList.add('capacitor-native');
    App.addListener('backButton', goBack);
  }
  setLanguage(initialLanguage(navigator.language, true)); // the phone's language until the saved one can be read
  const startup = await initStorage(isNative);
  if (!startup.ok) {
    showStartupError(startup.error);
    return;
  }
  applyLanguage(loadSettings().language);
  // Practice data without a tour just starting (the app was closed, or reloaded, mid-tour): bring the real data back.
  // The tour does not resume: its practice data has moved on from step 1.
  if (tutorialActive() && sessionStorage.getItem(TOUR_SESSION_KEY) !== TOUR_STARTING) {
    await endTutorial(); // reloads, or blocks with Try again
    return;
  }
  const { created } = await initState();
  const renamed = loadRenamedNotice();
  if (created && !tutorialActive()) void backUpDroppedReports();
  applyTheme(loadSettings().theme);
  hydrateIcons();
  // The installed app's version on the phone (e.g. 0.1.42 from CI); package.json in the browser.
  el.aboutVersion.textContent = isNative ? (await App.getInfo().catch(() => ({ version: packageVersion }))).version : `${packageVersion} (browser)`;
  initUpdateNotice(el.aboutVersion.textContent);
  wireNavigation();
  wireHeader();
  wireSettings();
  wireDialogs();
  wireSheetFade();
  wireBackup();
  initProductEditor(productsChanged);
  initGachaWheel();
  initCapsule();
  initCategoryEditor(productsChanged);
  onClick(el.startTutorialBtn, confirmStartTutorial);
  openScreen(activeScreenId());
  render();
  if (!tutorialActive()) void compressOldPictures(toWebp);
  if (tutorialActive()) {
    sessionStorage.setItem(TOUR_SESSION_KEY, 'running');
    runTour(TOUR_STEPS, () => void endTutorial());
  } else if (!tutorialOffered() && !hasOwnData()) {
    offerTutorial();
  } else if (renamed.length) {
    // Stored with the update, so it shows until closed (even if the app was killed first); then the stale-event check, one dialog at a time.
    showMessage(t('update.renamedTitle'), t('update.renamedText', { names: renamed.map(({ from, to }) => `${from} → ${to}`).join(', ') }), () => {
      clearRenamedNotice();
      checkStaleEvent();
    });
  } else {
    checkStaleEvent();
  }
}

void start();

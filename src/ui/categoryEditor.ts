// The Category screen: name, counting, pricing (one price or per product), bundles (Stock only), save and delete.
import { bundlesOf, isBundle } from '../bundle';
import { ACCENT, GENERAL, inCategory, intoCategory, intoDefault, moveBlocked, repairCategories, useDefaultName, withCategory } from '../categories';
import { feedback } from '../feedback';
import { chipInk, CURRENCY_SYMBOLS, fmt, formatInputNumber, parseCurrencyInput } from '../formatters';
import { t, tn } from '../i18n';
import { renameSales, saveProductHistory, saveProducts, saveSales, state } from '../state';
import { updateBlocked } from '../migrate';
import { stockView } from '../stock';
import { loadSettings, saveCategories, storedValues } from '../storage';
import type { Category } from '../types';
import { createIconElement } from './icons';
import { closeColorPicker, getPickerColor, movePicker, setPickerColor } from './colorPicker';
import { holdFill, wireHold, activeScreenId, closeSheet, el, openConfirmModal, openScreen, openSheet, showMessage, showToast } from './dom';

/** The category's name when the screen opened; null while adding one. */
let editing: string | null = null;
/** The form as it opened, so Back can tell whether there is anything to lose. */
let openedForm = '';
let onChange: () => void = () => {};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const currency = () => loadSettings().currency;
const money = (value: number | undefined) => (value === undefined ? '' : formatInputNumber(value, currency()));

/** Every category, plus one for a product type that has none (as on load), in the seller's order. */
export const allCategories = () => repairCategories(state.categories, state.productHistory);
const categoryCount = (name: string) => state.productHistory.filter((product) => inCategory(product, name)).length;

const picked = (group: HTMLElement) => group.querySelector<HTMLElement>('[aria-pressed="true"]')?.dataset.value;

function pick(group: HTMLElement, value: string) {
  for (const chip of group.querySelectorAll<HTMLElement>('.type-chip')) chip.setAttribute('aria-pressed', String(chip.dataset.value === value));
}

/** The price and cost show for one price only; the bundle for Stock only (a Simple category keeps its bundles, hidden). */
function showFields() {
  el.categoryPriceField.hidden = picked(el.categoryPricing) !== 'category';
  el.categoryBundleField.hidden = picked(el.categoryCounting) !== 'stock';
}

/** The picked colour; the accent itself is not stored, so such a category follows the app's. */
const pickedColor = () => {
  const color = getPickerColor().toLowerCase();
  return color === ACCENT ? undefined : color;
};

/** The screen's chips and Save take the category's colour; without one they keep the app's accent. */
function paint() {
  const color = pickedColor();
  const screen = el.categoryName.closest<HTMLElement>('.screen')!.style;
  if (!color) return ['--accent', '--on-accent'].forEach((name) => screen.removeProperty(name));
  const ink = chipInk(color);
  screen.setProperty('--accent', color);
  screen.setProperty('--on-accent', ink === 'var(--on-accent)' ? '#2b0d0d' : ink); // its own name here would loop
}

/** The picker's preview shows the category's name instead of a product. */
function previewName() {
  el.editPreviewName.textContent = el.categoryName.value.trim() || t('category.category');
  el.editPreviewPrice.textContent = '';
}

const MAX_BUNDLES = 10;

const bundleRows = () => [...el.categoryBundles.children].map((row) => {
  const [size, price] = row.querySelectorAll('input');
  return { size, price };
});

const syncAddBundle = () => (el.addBundleBtn.hidden = el.categoryBundles.children.length >= MAX_BUNDLES);

/** One bundle as a card, like a variant: items, price and a remove button (nothing is saved until Save). */
function bundleRow(bundle?: { size: number; price: number }) {
  const row = Object.assign(document.createElement('div'), { className: 'bundle-row' });
  const field = (label: string, value: string, mode: string, clean: (text: string) => string) => {
    const wrap = Object.assign(document.createElement('label'), { className: 'field' });
    const input = Object.assign(document.createElement('input'), { className: 'input', type: 'text', inputMode: mode, autocomplete: 'off', value });
    input.addEventListener('input', () => {
      input.value = clean(input.value);
      input.removeAttribute('aria-invalid');
    });
    wrap.append(Object.assign(document.createElement('span'), { className: 'field-label', textContent: label }), input);
    return wrap;
  };
  const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn variant-remove hold-delete' });
  remove.append(createIconElement('close'), holdFill());
  remove.setAttribute('aria-label', t('bundle.removeRow'));
  const removeRow = () => {
    row.remove();
    syncAddBundle();
    feedback('remove');
  };
  // Nothing is saved until Save, so a keyboard press needs no confirm.
  wireHold(remove, removeRow, removeRow);
  row.append(
    field(t('bundle.size'), bundle ? String(bundle.size) : '', 'numeric', (text) => text.replace(/\D/g, '')),
    field(t('bundle.price'), money(bundle?.price), 'decimal', (text) => formatInputNumber(text, currency())),
    remove,
  );
  return row;
}

/** Off hides the cards (they stay typed, so on brings them back); on with none starts one empty card. */
function showBundles() {
  const on = el.categoryBundleOn.checked;
  el.categoryBundleBody.hidden = !on;
  if (on && !el.categoryBundles.children.length) el.categoryBundles.append(bundleRow());
  syncAddBundle();
}

const form = () => JSON.stringify([el.categoryBundleOn.checked, bundleRows().map((row) => [row.size.value, row.price.value]), el.categoryName.value, pickedColor(), picked(el.categoryCounting), picked(el.categoryPricing), el.categoryPrice.value, el.categoryCost.value]);

/** Opens the Category screen for `name`, or to add one (null). */
export function openCategoryEditor(name: string | null) {
  const category = name === null ? undefined : allCategories().find((item) => same(item.name, name));
  editing = category?.name ?? null;
  // Products without a type belong to the default category (General): it can be renamed, never deleted.
  const general = Boolean(category && same(category.name, GENERAL));
  el.categoryEditTitle.textContent = t(category ? 'category.edit' : 'category.add');
  el.categoryName.value = category?.name ?? '';
  movePicker(el.categoryColorSlot);
  closeColorPicker();
  setPickerColor(category?.color ?? ACCENT);
  previewName();
  pick(el.categoryCounting, category?.counting ?? 'simple');
  pick(el.categoryPricing, category?.pricing ?? 'product');
  el.categoryPriceLabel.textContent = t('product.priceLabel', { symbol: CURRENCY_SYMBOLS[currency()] });
  el.categoryCostLabel.textContent = t('product.costLabel', { symbol: CURRENCY_SYMBOLS[currency()] });
  el.categoryPrice.value = money(category?.price);
  el.categoryCost.value = money(category?.cost);
  el.categoryBundles.replaceChildren(...bundlesOf(category).map((bundle) => bundleRow(bundle)));
  el.categoryBundleOn.checked = bundlesOf(category).length > 0;
  showBundles();
  el.deleteCategoryBtn.hidden = !category || general;
  for (const input of [el.categoryName, el.categoryPrice, el.categoryCost]) input.removeAttribute('aria-invalid');
  showFields();
  openedForm = form();
  openScreen('categoryEditScreen');
  paint();
}

function closeCategoryEditor() {
  editing = null;
  openScreen('productHistoryScreen');
  onChange();
}

const askDiscard = (leave: () => void) => openConfirmModal(t('discard.categoryMessage'), t('discard.button'), leave, { title: t('discard.title'), cancelLabel: t('discard.keep') });

/** A tab switch from the Category screen: unsaved changes ask first; otherwise `leave` runs at once. */
export function guardCategoryEditor(leave: () => void) {
  if (activeScreenId() !== 'categoryEditScreen' || form() === openedForm) leave();
  else askDiscard(leave);
}

function refuse(input: HTMLInputElement, message: string) {
  feedback('warn');
  showToast(message);
  input.setAttribute('aria-invalid', 'true');
  input.focus();
}

/** Names a rename (or with `move`, a Delete-move) would repeat, in the hidden and the active list (older data may differ). */
const blockedNames = (from: string, to: string, move = false) => [...new Set([state.productHistory, state.products].flatMap((list) => moveBlocked(list, from, to, move)))];

/** How many products' prices `next` changes. */
const priceChanges = (next: typeof state.productHistory) => next.filter((product, i) => product.price !== state.productHistory[i].price || product.cost !== state.productHistory[i].cost).length;

/** True (and says so) while the update waits on a damaged old list: saving categories then would stop it for good, so nothing changes. */
function blocked() {
  if (!updateBlocked(storedValues())) return false;
  feedback('warn');
  showMessage(t('category.category'), t('category.notSaved'));
  return true;
}

/** Writes the categories and both product lists in one tick; live sales follow renamed products (past events keep theirs). */
function commit(categories: Category[], category: Category, from: string, move = false) {
  const before = state.productHistory.map((product) => product.name);
  const fromDefault = same(from, GENERAL) && !move;
  for (const list of [state.products, state.productHistory]) list.splice(0, list.length, ...(fromDefault ? intoDefault(list, category) : intoCategory(list, category, from, move)));
  useDefaultName(categories);
  state.productHistory.forEach((product, i) => product.name !== before[i] && renameSales(before[i], product));
  state.categories = categories;
  saveCategories(categories);
  saveProducts();
  saveProductHistory();
  saveSales();
}

function saveCategory() {
  if (blocked()) return;
  const name = el.categoryName.value.trim().slice(0, 100);
  if (!name) return refuse(el.categoryName, t('category.nameNeeded'));
  const counting = picked(el.categoryCounting) === 'stock' ? 'stock' : 'simple';
  const pricing = picked(el.categoryPricing) === 'category' ? 'category' : 'product';
  const price = parseCurrencyInput(el.categoryPrice.value, currency());
  if (pricing === 'category' && !(el.categoryPrice.value.trim() && price >= 0)) return refuse(el.categoryPrice, t('category.priceNeeded'));
  const cost = parseCurrencyInput(el.categoryCost.value, currency());
  if (pricing === 'category' && !(el.categoryCost.value.trim() && cost >= 0)) return refuse(el.categoryCost, t('category.costNeeded'));
  const bundles: { size: number; price: number }[] = [];
  // Empty cards are ignored; a half-filled one is refused.
  for (const row of counting === 'stock' && el.categoryBundleOn.checked ? bundleRows() : []) {
    if (!row.size.value && !row.price.value) continue;
    const size = Number(row.size.value);
    const amount = parseCurrencyInput(row.price.value, currency());
    if (!(isBundle(size, amount) && size <= 99)) return refuse(row.size, t('category.bundleNeeded'));
    if (bundles.some((one) => one.size === size)) return refuse(row.size, t('category.bundleTwice', { size }));
    bundles.push({ size, price: amount });
  }
  bundles.sort((a, b) => a.size - b.size);
  const old = editing === null ? undefined : allCategories().find((item) => item.name === editing);
  const kept = counting === 'stock' ? bundles : bundlesOf(old);
  const isDefault = editing !== null && same(editing, GENERAL);
  const color = pickedColor();
  const category: Category = { name, counting, pricing, ...(color && { color }), ...(pricing === 'category' && { price, cost }), ...(kept.length && { bundles: kept }), ...(isDefault && { default: true as const }) };
  const list = allCategories();
  const next = withCategory(list, category, editing ?? undefined);
  if (next === list) return refuse(el.categoryName, t('category.nameTaken', { name }));
  const from = editing ?? name;
  const clash = from === name || isDefault ? [] : blockedNames(from, name); // the default's products have no name to change
  if (clash.length) {
    feedback('warn');
    showMessage(t('category.clashTitle'), t('category.clashText', { names: clash.join(', ') }));
    return;
  }
  const write = () => {
    commit(next, category, from);
    // Sell stays on a renamed category it was showing.
    if (editing !== null && same(stockView.type, editing)) stockView.type = name;
    feedback('success');
    showToast(t(editing === null ? 'toast.added' : 'toast.saved', { name }));
    closeCategoryEditor();
  };
  const changed = priceChanges(isDefault ? intoDefault(state.productHistory, category) : intoCategory(state.productHistory, category, from));
  if (!changed) return write();
  openConfirmModal(t('category.priceMessage', { products: tn('count.product', changed), name, price: fmt(price) }), t('category.priceButton'), write, { title: t('category.priceTitle'), danger: false });
}

function removeCategory(name: string, categories: Category[]) {
  state.categories = categories;
  saveCategories(categories);
  feedback('remove');
  showToast(t('toast.deleted', { name }));
  closeCategoryEditor();
}

/** No products: a plain confirm. With products: pick the category they move to (a name clash blocks that one), then confirm. */
function deleteCategory(ask: boolean) {
  const name = editing;
  if (name === null || blocked()) return;
  const others = () => allCategories().filter((category) => !same(category.name, name));
  const count = categoryCount(name);
  if (!count) {
    const remove = () => removeCategory(name, others());
    if (!ask) remove();
    else openConfirmModal(t('category.deleteMessage', { name }), t('delete'), remove, { title: t('category.deleteTitle') });
    return;
  }
  el.moveCategoryText.textContent = t('category.moveText', { products: tn('count.product', count), name });
  el.moveCategoryList.replaceChildren(
    ...others().map((target, index) => {
      const clash = blockedNames(name, target.name, true);
      const row = Object.assign(document.createElement('button'), { type: 'button', className: 'list-row list-row-link', disabled: clash.length > 0 });
      row.style.setProperty('--i', String(index));
      const main = Object.assign(document.createElement('span'), { className: 'list-main' });
      main.append(
        Object.assign(document.createElement('strong'), { className: 'list-title', textContent: target.name }),
        Object.assign(document.createElement('span'), { className: 'list-sub', textContent: clash.length ? t('category.clash', { names: clash.join(', ') }) : t(target.counting === 'stock' ? 'category.stock' : 'category.simple') }),
      );
      row.append(main);
      row.addEventListener('click', () => confirmMove(name, target, count));
      return row;
    }),
  );
  // Nowhere to move them (the only category, or every target blocked): say so; Cancel stays.
  const rows = [...el.moveCategoryList.querySelectorAll('button')];
  if (!rows.some((row) => !row.disabled)) el.moveCategoryText.textContent = t('category.addFirst');
  el.moveCategoryList.hidden = !rows.length;
  openSheet(el.moveCategoryOverlay);
}

function confirmMove(from: string, target: Category, count: number) {
  closeSheet(el.moveCategoryOverlay);
  const changed = priceChanges(intoCategory(state.productHistory, target, from, true));
  const prices = changed ? ` ${t('category.movePrices', { products: tn('count.product', changed), price: fmt(target.price ?? 0) })}` : '';
  openConfirmModal(
    t('category.moveMessage', { products: tn('count.product', count), target: target.name, name: from }) + prices,
    t('delete'),
    () => {
      const categories = allCategories().filter((category) => !same(category.name, from));
      commit(categories, target, from, true);
      removeCategory(from, categories);
    },
    { title: t('category.deleteTitle') },
  );
}

/** Wires the screen's static controls once. `changed` runs after any save, delete or close. */
export function initCategoryEditor(changed: () => void) {
  onChange = changed;
  el.addCategoryBtn.addEventListener('click', () => {
    closeSheet(el.addOverlay);
    openCategoryEditor(null);
  });
  el.categoryName.addEventListener('input', previewName);
  el.colorField.addEventListener('colorchange', () => activeScreenId() === 'categoryEditScreen' && paint());
  for (const group of [el.categoryCounting, el.categoryPricing]) {
    group.addEventListener('click', (event) => {
      const value = (event.target as HTMLElement).closest<HTMLElement>('.type-chip')?.dataset.value;
      if (!value) return;
      pick(group, value);
      feedback('step');
      showFields();
    });
  }
  for (const input of [el.categoryPrice, el.categoryCost]) input.addEventListener('input', () => (input.value = formatInputNumber(input.value, currency())));
  el.categoryBundleOn.addEventListener('change', () => {
    showBundles();
    feedback('step');
  });
  el.addBundleBtn.addEventListener('click', () => {
    const row = bundleRow();
    el.categoryBundles.append(row);
    syncAddBundle();
    feedback('step');
    row.querySelector('input')!.focus();
  });
  for (const input of [el.categoryName, el.categoryPrice, el.categoryCost]) input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
  el.saveCategoryBtn.addEventListener('click', saveCategory);
  wireHold(el.deleteCategoryBtn, () => deleteCategory(false), () => deleteCategory(true));
  el.closeCategoryBtn.addEventListener('click', () => (form() === openedForm ? closeCategoryEditor() : askDiscard(closeCategoryEditor)));
  const closeMove = () => closeSheet(el.moveCategoryOverlay);
  for (const button of [el.moveCategoryCloseBtn, el.moveCategoryCancelBtn]) button.addEventListener('click', closeMove);
  el.moveCategoryOverlay.addEventListener('click', (event) => event.target === el.moveCategoryOverlay && closeMove());
  document.addEventListener('keydown', (event) => event.key === 'Escape' && el.moveCategoryOverlay.classList.contains('open') && closeMove());
}

// Add / edit / remove a product, or a whole group of variants (Group switch on).
import { ensureProductHistory, generateUUID } from '../data';
import { feedback } from '../feedback';
import { CURRENCY_SYMBOLS, formatInputNumber, parseCurrencyInput, chipInk } from '../formatters';
import { shrink } from '../pictures';
import { DEFAULT_PAYMENTS, PAYMENT_METHODS, paymentClass, productPayments, togglePayment } from '../payments';
import { deleteProduct, renameSales, saveProductHistory, saveProducts, saveSales, state } from '../state';
import { loadSettings, roomFor } from '../storage';
import { initTileDrag } from './tileDrag';
import { closeColorPicker, getPickerColor, initColorPicker, movePicker, setPickerColor } from './colorPicker';
import { openSheet, closeSheet, activeScreenId, el, openConfirmModal, openScreen, showToast, wireHold, holdFill } from './dom';
import { createIconElement } from './icons';
import { t, tn } from '../i18n';
import { MAX_NAME } from '../backup';
import { groupedName, groupMembers, planGroup, reorderByIds, shortName, ungroup, variantLabel, type VariantRow } from '../groups';
import { GENERAL, inCategory, placedName } from '../categories';
import { soldOut, stockView } from '../stock';
import { capsulePool, MAX_WEIGHT, weightOf } from '../gacha';
import type { Prize, Product } from '../types';
import { allCategories, openCategoryEditor } from './categoryEditor';

// Exactly one of these is set while editing; neither means "add a new product".
let editingIndex = -1;
let editingHistoryIndex: number | null = null;
/** The group's products when the editor opened (or the product the switch turned into a group): what Save updates or hides. */
let members: Product[] = [];
let returnScreen = 'salesScreen';
let onChange: () => void = () => {};
let selectedPayments: string[] = DEFAULT_PAYMENTS;
/** Selection order, oldest first: which pick a third tap swaps out. */
let paymentPickOrder: string[] = DEFAULT_PAYMENTS;
/** The group form as it opened, so Back can tell whether there is anything to lose. */
let openedForm = '';
/** The picked category's name ('' when there is none); nothing is written until Save. */
let pickedName = '';
/** The colour the category gave, while the seller hasn't picked another: it follows a category change. */
let categoryColor: string | null = null;

const currency = () => loadSettings().currency;
const money = (value: number) => (value ? formatInputNumber(value, currency()) : '');
/** A variant cell's number without the currency symbol, which its column header already shows. */
const bare = (raw: string | number) => formatInputNumber(raw, currency()).replace(/^\S+ /, '');
const count = (value: string) => Math.min(1_000_000, Number.parseInt(value.replace(/\D/g, ''), 10) || 0);
const gachaOn = () => el.editGroupToggle.checked && el.editGachaToggle.checked;
/** The Gacha look: the wheel is a group of typed variants, the capsule a single product with a prize pool. */
let look: 'wheel' | 'capsule' = 'wheel';
const capsuleOn = () => el.editGachaToggle.checked && look === 'capsule';

/**
 * The prize pool: one folded box per category. Its own row offers the whole category; opening it picks single items
 * (and their pictures). Weight and ★ show only on what is picked, next to the chance that gives.
 */
function renderPrizes(prizes: Prize[]) {
  const editing = editedProduct();
  const products = state.products.filter((product) => !product.prizes && product.id !== editing?.id);
  const controls = (label: string, key: Partial<Prize>) => {
    const found = prizes.find((prize) => (key.productId ? prize.productId === key.productId : prize.category === key.category));
    const tick = Object.assign(document.createElement('input'), { type: 'checkbox', className: 'prize-tick', checked: Boolean(found) });
    const weight = Object.assign(document.createElement('input'), { type: 'text', inputMode: 'numeric', className: 'input prize-weight', value: String(found?.weight ?? 1) });
    weight.setAttribute('aria-label', `${t('gacha.weight')}: ${label}`);
    const grand = Object.assign(document.createElement('button'), { type: 'button', className: 'type-chip prize-grand', textContent: '★' });
    grand.setAttribute('aria-label', `${t('gacha.grandShort')}: ${label}`);
    grand.setAttribute('aria-pressed', String(Boolean(found?.grand)));
    grand.addEventListener('click', () => {
      grand.setAttribute('aria-pressed', String(grand.getAttribute('aria-pressed') !== 'true'));
      feedback('step');
    });
    const name = Object.assign(document.createElement('span'), { className: 'group-row-label prize-name' });
    name.append(Object.assign(document.createElement('span'), { textContent: label }), Object.assign(document.createElement('small'), { className: 'prize-note' }));
    return { tick, name, weight, grand };
  };
  // The columns' names: a bare number says nothing on its own.
  const header = Object.assign(document.createElement('div'), { className: 'group-row prize-header' });
  header.setAttribute('aria-hidden', 'true');
  header.append(...[['gacha.prizes', 'group-row-label'], ['gacha.weight', 'prize-col-weight'], ['gacha.grandColumn', 'prize-col-grand']].map(([key, className]) => Object.assign(document.createElement('span'), { className, textContent: t(key as 'gacha.weight') })));
  el.prizeList.replaceChildren(
    header,
    ...allCategories().flatMap((category) => {
      const members = products.filter((product) => same(product.type || GENERAL, category.name));
      if (!members.length) return [];
      const group = Object.assign(document.createElement('details'), { className: 'prize-group' });
      const head = Object.assign(document.createElement('summary'), { className: 'group-row prize-row' });
      head.dataset.category = category.name;
      head.dataset.count = String(members.length);
      const all = controls(category.name, { category: category.name });
      all.tick.setAttribute('aria-label', t('gacha.allOf', { name: category.name }));
      head.append(all.tick, all.name, all.weight, all.grand, createIconElement('chevron-right'));
      const items = members.map((product) => {
        const row = Object.assign(document.createElement('div'), { className: 'group-row prize-row prize-item' });
        row.dataset.product = product.id!;
        const one = controls(product.name, { productId: product.id });
        const label = Object.assign(document.createElement('label'), { className: 'prize-pick' });
        label.append(one.tick, one.name);
        row.append(pictureField(row, product.image), label, one.weight, one.grand);
        return row;
      });
      group.append(head, ...items);
      group.open = prizes.some((prize) => prize.productId && members.some((product) => product.id === prize.productId));
      return [group];
    }),
  );
  showPrizeChances();
}

/** Keeps each row's note current (items, chance), and greys single picks while their whole category is picked. */
function showPrizeChances() {
  // The draw's own maths, with nothing sold out.
  const pool = capsulePool({ prizes: readPrizes() } as Product, state.products, () => false);
  const total = pool.reduce((sum, win) => sum + win.weight, 0);
  el.prizeSummary.textContent = tn('count.item', pool.length);
  for (const row of el.prizeList.querySelectorAll<HTMLElement>('.prize-row')) {
    const tick = row.querySelector<HTMLInputElement>('.prize-tick')!;
    const whole = row.closest('.prize-group')!.querySelector<HTMLInputElement>('summary .prize-tick')!.checked;
    const item = Boolean(row.dataset.product);
    tick.disabled = item && whole;
    row.classList.toggle('is-picked', tick.checked && !tick.disabled);
    // An item's own chance; a category's is all of its items together, however they were picked.
    const weight = pool.reduce((sum, win) => sum + ((item ? win.product.id === row.dataset.product : inCategory(win.product, row.dataset.category!)) ? win.weight : 0), 0);
    const chance = weight && !(item && whole) ? `${Math.round((weight / total) * 1000) / 10}%` : '';
    const note = item ? (whole ? t('gacha.inCategory') : chance) : [tn('count.item', Number(row.dataset.count)), chance].filter(Boolean).join(' · ');
    row.querySelector('.prize-note')!.textContent = note;
  }
}

/** Shows the rows matching the search; a match inside a folded category opens it. */
function searchPrizes() {
  const wanted = el.prizeSearch.value.trim().toLowerCase();
  for (const group of el.prizeList.querySelectorAll<HTMLDetailsElement>('.prize-group')) {
    const inName = group.querySelector('summary')!.dataset.category!.toLowerCase().includes(wanted);
    let hits = 0;
    for (const row of group.querySelectorAll<HTMLElement>('.prize-item')) {
      const hit = !wanted || inName || row.querySelector('.prize-name span')!.textContent!.toLowerCase().includes(wanted);
      row.hidden = !hit;
      hits += hit ? 1 : 0;
    }
    group.hidden = !hits;
    if (wanted && !inName && hits) group.open = true;
  }
}

/** The pictures as the prize rows show them, one per product row. */
const prizePictures = () => [...el.prizeList.querySelectorAll<HTMLElement>('.prize-row[data-product]')].map((row) => ({ id: row.dataset.product!, image: row.dataset.image }));

/** Puts changed prize pictures on their products (the same picture the product has everywhere). */
function savePrizePictures() {
  for (const { id, image } of prizePictures()) {
    for (const item of [...state.products, ...state.productHistory]) {
      if (item.id !== id || item.image === image) continue;
      if (image) item.image = image;
      else delete item.image;
    }
  }
}

function readPrizes(): Prize[] {
  return [...el.prizeList.querySelectorAll<HTMLElement>('.prize-row')].filter((row) => {
    const tick = row.querySelector<HTMLInputElement>('.prize-tick')!;
    // A single item counts only while its whole category isn't picked.
    return tick.checked && !(row.dataset.product && row.closest('.prize-group')!.querySelector<HTMLInputElement>('summary .prize-tick')!.checked);
  }).map((row) => ({
    ...(row.dataset.product ? { productId: row.dataset.product } : { category: row.dataset.category }),
    weight: Math.min(MAX_WEIGHT, Math.max(1, count(row.querySelector<HTMLInputElement>('.prize-weight')!.value))),
    ...(row.querySelector('.prize-grand')!.getAttribute('aria-pressed') === 'true' && { grand: true }),
  }));
}
/** The spin's one price: the category's, else what the field says. */
const spinPrice = () => onePrice() ?? (parseCurrencyInput(el.editSpinPrice.value, currency()) || 0);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const picked = () => allCategories().find((category) => same(category.name, pickedName));
const pickedStock = () => picked()?.counting === 'stock';
/** The category's one price; undefined when each product has its own. */
const onePrice = () => {
  const category = picked();
  return category?.pricing === 'category' ? (category.price ?? 0) : undefined;
};
/** The category's one cost; undefined when each product has its own (or the category predates cost). */
const oneCost = () => {
  const category = picked();
  return category?.pricing === 'category' ? category.cost : undefined;
};
const defaultColor = () => picked()?.color ?? '#FD6E6E';
/** The stored type: '' for General. */
const pickedType = () => (pickedName && !same(pickedName, GENERAL) ? pickedName : '');
/** Every product once, active ones first (in Sell order), then hidden ones. */
const allProducts = () => [...new Map([...state.products, ...state.productHistory].map((product) => [product.id ?? product.name, product])).values()];

/** index >= 0 edits an active product; historyIndex edits an inactive one; neither means "add". A grouped product opens its whole group. */
export function openProductEditor(index: number, historyIndex: number | null = null) {
  const currentScreen = activeScreenId();
  if (currentScreen !== 'productEditScreen') returnScreen = currentScreen;

  editingIndex = index;
  editingHistoryIndex = index < 0 ? historyIndex : null;
  const source = editedProduct();
  closeColorPicker();

  el.productEditTitle.textContent = source ? t('product.edit') : t('add_product');
  const symbol = CURRENCY_SYMBOLS[currency()];
  el.editPriceLabel.textContent = t('product.priceLabel', { symbol });
  el.spinPriceLabel.textContent = t('gacha.price', { symbol });
  el.editCostLabel.textContent = t('product.costLabel', { symbol });
  el.editName.value = source ? shortName(source) : '';
  // The product's category; adding: Sell's chosen one, else General, else the first.
  const categories = allCategories();
  const wanted = source ? source.type || GENERAL : stockView.type || GENERAL;
  pickedName = (categories.find((category) => same(category.name, wanted)) ?? categories.find((category) => same(category.name, GENERAL)) ?? categories[0])?.name ?? '';
  renderCategoryOptions();
  el.editStock.value = source?.stock ? String(source.stock) : '';
  el.editPrice.value = money(source?.price ?? 0);
  el.editCost.value = money(source?.cost ?? 0);
  members = source ? groupMembers(allProducts(), source) : [];
  el.editGroup.value = members[0]?.group ?? '';
  if (source) {
    el.editVariants.replaceChildren(...members.map((member) => variantRow({ id: member.id, variant: variantLabel(member), price: member.price, cost: member.cost, stock: member.stock, image: member.image, weight: member.weight, grandPrize: member.grandPrize })));
    el.editGachaToggle.checked = Boolean(members[0]?.gacha || source.prizes);
    look = source.prizes ? 'capsule' : 'wheel';
    if (source.prizes) renderPrizes(source.prizes);
    else el.prizeList.replaceChildren();
    el.editSizedToggle.checked = Boolean(members[0]?.wheelSized);
    el.editOddsToggle.checked = Boolean(members[0]?.showOdds);
    el.editSpinPrice.value = money(members[0]?.price ?? source.price);
    setGroupMode(members.length > 0);
  } else {
    el.editVariants.replaceChildren();
    el.editGachaToggle.checked = el.editSizedToggle.checked = el.editOddsToggle.checked = false;
    look = 'wheel';
    el.prizeList.replaceChildren();
    el.editSpinPrice.value = '';
    setGroupMode(false);
  }
  showCategoryFields();
  movePicker(null);
  setPickerColor(source?.color ?? defaultColor());
  categoryColor = !source || same(source.color, defaultColor()) ? pickedColor() : null;
  selectedPayments = source ? productPayments(source) : DEFAULT_PAYMENTS;
  paymentPickOrder = [...selectedPayments];
  renderPaymentOptions();
  updatePreview();
  for (const input of [el.editGroup, el.editName]) input.removeAttribute('aria-invalid');
  el.editPrice.placeholder = t('product.freePlaceholder');
  openedForm = groupForm();
  openScreen('productEditScreen');
}

/** Price shows for per-product pricing only (product and each variant); Stock for Stock categories only. */
function showCategoryFields() {
  const stock = pickedStock();
  const fixed = onePrice() !== undefined;
  el.stockField.hidden = !stock;
  el.editPriceField.hidden = fixed;
  el.editCost.closest('label')!.hidden = oneCost() !== undefined;
  el.groupNameLabel.textContent = t(stock ? 'stock.character' : 'product.groupName');
  // 7: the example under Character is a character, not a type.
  el.editGroup.placeholder = t(stock ? 'stock.characterPlaceholder' : 'product.groupPlaceholder');
  el.spinPriceField.hidden = !gachaOn() || fixed;
  el.gachaOptions.hidden = !gachaOn();
  el.gachaLookRow.hidden = !el.editGachaToggle.checked;
  el.prizeField.hidden = !capsuleOn();
  for (const chip of el.gachaLook.querySelectorAll<HTMLElement>('.type-chip')) chip.setAttribute('aria-pressed', String(chip.dataset.value === look));
  // A capsule has no cost or stock of its own: the prize's count.
  if (capsuleOn()) {
    el.editCost.closest('label')!.hidden = true;
    el.stockField.hidden = true;
  }
  for (const row of el.editVariants.children) showCells(row);
}

function showCells(row: Element) {
  const [, price, cost, stock, weight] = row.querySelectorAll('input');
  price.hidden = onePrice() !== undefined || gachaOn();
  weight.hidden = !gachaOn();
  row.querySelector<HTMLButtonElement>('.variant-grand')!.hidden = !gachaOn();
  cost.hidden = oneCost() !== undefined;
  stock.hidden = !pickedStock();
}

/** One chip per category; with none (General is always loaded, so only damaged state), a button that adds one. */
function renderCategoryOptions() {
  const categories = allCategories();
  if (!categories.length) {
    const add = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-secondary', textContent: t('category.add') });
    add.addEventListener('click', () => guardProductEditor(() => openCategoryEditor(null)));
    el.typeOptions.replaceChildren(add);
    return;
  }
  const focused = [...el.typeOptions.children].indexOf(document.activeElement!);
  el.typeOptions.replaceChildren(
    ...categories.map((category) => {
      const chip = Object.assign(document.createElement('button'), { type: 'button', className: 'type-chip', textContent: category.name });
      chip.dataset.value = category.name;
      chip.setAttribute('aria-pressed', String(category.name === pickedName));
      // The category's own colour, as on Sell; none = the app's.
      chip.classList.add('has-color');
      chip.style.setProperty('--chip', category.color ?? 'var(--accent)');
      chip.style.setProperty('--chip-ink', category.color ? chipInk(category.color) : 'var(--on-accent)');
      return chip;
    }),
  );
  if (focused >= 0) (el.typeOptions.children[focused] as HTMLElement | undefined)?.focus();
}

/** The fields follow the picked category at once; a new product nobody has typed in yet refills for it. */
function pickCategory(name: string) {
  const follows = pickedColor() === categoryColor;
  pickedName = name;
  if (follows) {
    setPickerColor(defaultColor());
    categoryColor = pickedColor();
  }
  feedback('step');
  renderCategoryOptions();
  showCategoryFields();
  updatePreview();
}

/** The group's name and filled rows ('' with Group off or nothing typed): what Back compares with how the editor opened. */
function groupForm() {
  const shared = [pickedType(), pickedColor(), [...selectedPayments].sort()];
  if (!el.editGroupToggle.checked) return JSON.stringify([capsuleOn() && [readPrizes(), prizePictures()], el.editName.value, el.editPrice.value, el.editCost.value, el.editStock.value, ...shared]);
  const rows = readRows().filter((row) => row.id || row.variant.trim() || row.price || row.cost || row.stock || row.image);
  return JSON.stringify([el.editGroup.value, rows, ...shared, gachaOn() && [spinPrice(), el.editSizedToggle.checked, el.editOddsToggle.checked]]);
}

function setGroupMode(on: boolean) {
  el.editGroupToggle.checked = on;
  el.productFields.hidden = on;
  el.groupNameField.hidden = el.variantsField.hidden = !on;
  if (!on && look === 'wheel') el.editGachaToggle.checked = false;
  showCategoryFields();
  el.removeProductBtn.hidden = !(editedProduct() || members.length);
  el.removeProductBtn.title = t(on ? 'product.holdDeleteGroup' : 'product.holdDelete');
  el.removeProductBtn.setAttribute('aria-label', el.removeProductBtn.title);
}

/** The variant's picture square: tap to add or change; the small × takes it off (kept on the row until Save). */
function pictureField(row: HTMLElement, image?: string) {
  const field = Object.assign(document.createElement('div'), { className: 'variant-picture' });
  const file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
  const choose = Object.assign(document.createElement('button'), { type: 'button', className: 'variant-picture-add' });
  const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'variant-picture-remove hold-delete' });
  remove.setAttribute('aria-label', t('variant.removePicture'));
  remove.append(createIconElement('close'), holdFill());
  const show = (value?: string) => {
    if (value) row.dataset.image = value;
    else delete row.dataset.image;
    choose.replaceChildren(value ? Object.assign(document.createElement('img'), { src: value, alt: '', loading: 'lazy', decoding: 'async' }) : createIconElement('plus'));
    choose.setAttribute('aria-label', t(value ? 'variant.changePicture' : 'variant.addPicture'));
    remove.hidden = !value;
  };
  choose.addEventListener('click', () => file.click());
  wireHold(remove, () => show(), () => show());
  file.addEventListener('change', async () => {
    const picked = file.files?.[0];
    file.value = '';
    if (!picked) return;
    try {
      const picture = await shrink(picked);
      if (roomFor(picture.length)) show(picture);
      else showToast(t('variant.noSpace'));
    } catch {
      showToast(t('variant.badPicture'));
    }
  });
  show(image);
  // The file input stays out of the row, whose inputs are read by position.
  field.append(choose, remove);
  return field;
}

/** One variant card: picture | name and × / price, cost, stock. Its id (if any) ties it to the product it saves into. */
function variantRow(row: VariantRow = { variant: '', price: 0, cost: 0 }) {
  const div = Object.assign(document.createElement('div'), { className: 'variant-row' });
  if (row.id) div.dataset.id = row.id;
  const input = (value: string, label: string, numeric: boolean, placeholder: string) => {
    const field = Object.assign(document.createElement('input'), { className: 'input', type: 'text', value, autocomplete: 'off', maxLength: 1000 });
    field.setAttribute('aria-label', label);
    if (numeric) field.inputMode = 'decimal';
    field.placeholder = placeholder;
    return field;
  };
  const labelled = (label: string, field: HTMLInputElement) => {
    const wrap = Object.assign(document.createElement('label'), { className: 'variant-num' });
    wrap.append(Object.assign(document.createElement('span'), { textContent: label }), field);
    return wrap;
  };
  const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn variant-remove hold-delete' });
  remove.setAttribute('aria-label', t('product.removeVariant'));
  remove.append(createIconElement('close'), holdFill());
  // Held like Delete, so Save doesn't ask again. A keyboard press asks first for a saved variant; a new row just goes.
  const removeRow = () => { div.remove(); feedback('step'); updatePreview(); };
  const askRemove = () => {
    if (!div.dataset.id) return removeRow();
    const name = groupedName(el.editGroup.value.trim(), div.querySelector('input')!.value.trim());
    openConfirmModal(t('product.removeVariantsMessage', { names: `'${name}'` }), t('delete'), removeRow, { title: t('product.removeVariantsTitle') });
  };
  wireHold(remove, removeRow, askRemove);
  const symbol = CURRENCY_SYMBOLS[currency()];
  const priceLabel = t('product.priceLabel', { symbol });
  const costLabel = t('product.costShort', { symbol });
  const stock = input(row.stock ? String(row.stock) : '', t('stock.stock'), false, '0');
  stock.inputMode = 'numeric';
  const numbers = Object.assign(document.createElement('div'), { className: 'variant-nums' });
  const weight = input(String(row.weight ?? weightOf({} as Product)), t('gacha.weight'), false, '1');
  weight.inputMode = 'numeric';
  const grand = Object.assign(document.createElement('button'), { type: 'button', className: 'type-chip variant-grand', textContent: `★ ${t('gacha.grandShort')}` });
  grand.setAttribute('aria-pressed', String(Boolean(row.grandPrize)));
  grand.addEventListener('click', () => {
    grand.setAttribute('aria-pressed', String(grand.getAttribute('aria-pressed') !== 'true'));
    feedback('step');
  });
  numbers.append(
    labelled(priceLabel, input(bare(row.price || ''), priceLabel, true, t('product.freePlaceholder'))),
    labelled(costLabel, input(bare(row.cost || ''), costLabel, true, '0')),
    labelled(t('stock.stock'), stock),
    labelled(t('gacha.weight'), weight),
    grand,
  );
  div.append(pictureField(div, row.image), input(row.variant, t('product.variant'), false, t('product.variantPlaceholder')), remove, numbers);
  showCells(div);
  return div;
}

/** The rows as the picked category saves them: its one price, and stock only in a Stock category. */
function readRows(): VariantRow[] {
  const fixed = onePrice();
  const fixedCost = oneCost();
  const stocked = pickedStock();
  return [...el.editVariants.children].map((div) => {
    const [variant, price, cost, stock, weight] = [...div.querySelectorAll('input')].map((input) => input.value);
    const gacha = gachaOn() && { weight: weight.trim() ? Math.min(MAX_WEIGHT, count(weight)) : 1, grandPrize: div.querySelector('.variant-grand')!.getAttribute('aria-pressed') === 'true' };
    const id = (div as HTMLElement).dataset.id;
    const image = (div as HTMLElement).dataset.image;
    // An untouched row takes no shared price or cost, so it stays blank and is not saved as a product.
    const blank = !id && !variant.trim() && !image && !stock?.trim();
    return { id, image, variant, price: gacha ? (blank ? 0 : spinPrice()) : fixed !== undefined && fixed !== null ? (blank ? 0 : fixed) : parseCurrencyInput(price, currency()) || 0, cost: fixedCost !== undefined && fixedCost !== null ? (blank ? 0 : fixedCost) : parseCurrencyInput(cost, currency()) || 0, ...(stocked && { stock: count(stock) }), ...gacha };
  });
}

/** The price already typed, to start the spin price from: the first variant's. */
const readPrice = () => parseCurrencyInput(el.editVariants.querySelectorAll('input')[1]?.value ?? '', currency()) || 0;

/** Switch on: the product becomes the group's first variant (its real name unchanged) plus an empty row. Off: only with one variant left. */
function onGroupToggle() {
  if (el.editGroupToggle.checked) {
    const edited = editedProduct();
    // Back on after switching off keeps the original members, so the rows removed before still go on Save.
    if (edited && !members.some((member) => member.id === edited.id)) members = [...members, edited];
    el.editGroup.value = el.editName.value.trim();
    const price = parseCurrencyInput(el.editPrice.value, currency()) || 0;
    const cost = parseCurrencyInput(el.editCost.value, currency()) || 0;
    el.editVariants.replaceChildren(variantRow({ id: edited?.id, variant: '', price, cost, stock: count(el.editStock.value) }), variantRow());
  } else {
    const single = ungroup(el.editGroup.value, readRows());
    if (!single) {
      el.editGroupToggle.checked = true;
      feedback('warn');
      showToast(t('product.ungroupFirst'));
      return;
    }
    // The one variant is now the product being edited; the members whose rows were removed are hidden on Save.
    editingIndex = state.products.findIndex((product) => product.id === single.id);
    const historyIndex = state.productHistory.findIndex((product) => product.id === single.id);
    editingHistoryIndex = editingIndex < 0 && historyIndex >= 0 ? historyIndex : null;
    el.editName.value = single.name;
    el.editStock.value = single.stock ? String(single.stock) : '';
    el.editPrice.value = money(single.price);
    el.editCost.value = money(single.cost);
  }
  feedback('step');
  setGroupMode(el.editGroupToggle.checked);
  updatePreview();
}

/** One toggle per method; a third tap swaps out the oldest pick, so every chip stays readable and tappable. */
function renderPaymentOptions() {
  const focused = (document.activeElement as HTMLElement | null)?.dataset.method;
  el.editPayments.replaceChildren(
    ...PAYMENT_METHODS.map((method) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: `payment-option ${paymentClass(method)}`, textContent: method });
      button.dataset.method = method;
      button.setAttribute('aria-pressed', String(selectedPayments.includes(method)));
      return button;
    }),
  );
  if (focused) el.editPayments.querySelector<HTMLElement>(`[data-method="${focused}"]`)?.focus();
}

function onPaymentOptionClick(event: MouseEvent) {
  const method = (event.target as HTMLElement).closest<HTMLElement>('.payment-option')?.dataset.method;
  if (!method) return;
  if (selectedPayments.includes(method) && selectedPayments.length === 1) {
    feedback('warn');
    showToast(t('payments.needOne'));
    return;
  }
  selectedPayments = togglePayment(selectedPayments, method, paymentPickOrder[0]);
  paymentPickOrder = [...paymentPickOrder.filter((item) => selectedPayments.includes(item)), ...selectedPayments.filter((item) => !paymentPickOrder.includes(item))];
  feedback('step');
  renderPaymentOptions();
}

/** Mirrors the form into the tile preview on the colour field: a product's name and price, or a group's name and variants. */
function updatePreview() {
  if (el.editGroupToggle.checked) {
    el.editPreviewName.textContent = el.editGroup.value.trim() || t('product.groupName');
    el.editPreviewPrice.textContent = readRows().map((row) => row.variant.trim()).filter(Boolean).join(' · ');
    return;
  }
  el.editPreviewName.textContent = el.editName.value.trim() || t('product_name');
  const price = onePrice() ?? parseCurrencyInput(el.editPrice.value, currency());
  el.editPreviewPrice.textContent = price > 0 ? money(price) : t('price.free');
}

/** Opens the editor for a product by name, whether it is active or only in history. */
export function editProductByName(name: string) {
  const index = state.products.findIndex((product) => product.name === name);
  if (index >= 0) {
    openProductEditor(index);
    return;
  }
  const historyIndex = state.productHistory.findIndex((product) => product.name === name);
  if (historyIndex >= 0) openProductEditor(-1, historyIndex);
  else showToast(t('toast.notFound', { name }));
}

/** The product being edited, or null when adding. */
function editedProduct() {
  return editingIndex >= 0 ? state.products[editingIndex] : editingHistoryIndex !== null ? state.productHistory[editingHistoryIndex] : null;
}

/** Back: leaving changed group rows asks first (Keep editing / Discard), like a past-event edit. */
function leaveProductEditor() {
  if (groupForm() === openedForm) closeProductEditor();
  else openConfirmModal(t('discard.productMessage'), t('discard.button'), closeProductEditor, { title: t('discard.title'), cancelLabel: t('discard.keep') });
}


/** A tab switch from the editor: changed group rows ask first, like Back does; otherwise `leave` runs at once. */
export function guardProductEditor(leave: () => void) {
  if (activeScreenId() !== 'productEditScreen' || groupForm() === openedForm) leave();
  else openConfirmModal(t('discard.productMessage'), t('discard.button'), leave, { title: t('discard.title'), cancelLabel: t('discard.keep') });
}

function closeProductEditor() {
  closeColorPicker();
  editingIndex = -1;
  editingHistoryIndex = null;
  members = [];
  openScreen(returnScreen);
  onChange();
}

/** The one place a product (or a whole group) is deleted for good.
 *  Held Delete deletes at once; a keyboard or screen-reader press (`ask`) confirms in a dialog first. */
function removeEditedProduct(ask: boolean) {
  const group = el.editGroupToggle.checked;
  const removed = group ? members : [editedProduct()].filter((product) => product !== null);
  if (!removed.length) return;
  const name = group ? el.editGroup.value.trim() || removed[0].group || removed[0].name : removed[0].name;
  const remove = () => {
    for (const product of removed) deleteProduct(product.name);
    feedback('remove');
    showToast(t('toast.deleted', { name }));
    closeProductEditor();
  };
  if (!ask) remove();
  else openConfirmModal(t(group ? 'product.deleteGroupMessage' : 'product.deleteMessage', { name }), t('delete'), remove, { title: t(group ? 'product.deleteGroupTitle' : 'product.deleteTitle') });
}

const pickedColor = () => {
  const color = getPickerColor();
  return color.startsWith('#') ? color : `#${color}`;
};

function saveEditedProduct() {
  if (!picked()) {
    feedback('warn');
    showToast(t('category.needed'));
    (el.typeOptions.firstElementChild as HTMLElement | null)?.focus();
    return;
  }
  const type = pickedType();
  const stock = pickedStock();
  stockView.type = pickedName;
  if (el.editGroupToggle.checked) {
    saveGroup(type, stock);
    return;
  }
  const typed = el.editName.value.trim() || t('product.defaultName', { n: state.products.length + 1 });
  let editing = editedProduct();
  // Same category and name: name and type stay exactly as they are (the shared rule in categories.ts).
  const placed = placedName(editing, pickedName, typed, MAX_NAME);
  const name = placed.name;
  // `type` undefined (not left out) so a product moved to General drops it; in a Simple category an existing product keeps its stock number, a new one gets none.
  const prizes = capsuleOn() ? readPrizes() : undefined;
  if (prizes && !prizes.length) {
    feedback('warn');
    showToast(t('gacha.needPrize'));
    return;
  }
  const stockFields = { type: placed.type, stock: prizes ? undefined : stock ? count(el.editStock.value) : editing?.stock, prizes };
  const price = onePrice() ?? (parseCurrencyInput(el.editPrice.value, currency()) || 0);
  const cost = oneCost() ?? (parseCurrencyInput(el.editCost.value, currency()) || 0);
  const color = pickedColor();

  const originalName = editing?.name ?? null;
  // Product names are the identity key for sales and history, so a clash would silently merge two products (ignoring case, so they never look alike).
  // A new product may still take a hidden product's exact name: that replaces it, as before.
  const others = (list: Product[]) => list.filter((product) => product.id === editing?.id || !members.some((member) => member.id === product.id));
  const clashes = [state.products, editing ? state.productHistory : state.productHistory.filter((product) => product.name !== name)].some((list) =>
    others(list).some((product) => product.name.toLowerCase() === name.toLowerCase() && product.name !== originalName),
  );
  // Only a changed name is checked: older data may hold names differing only in case, and those must stay editable.
  if (name !== originalName && clashes) {
    feedback('warn');
    showToast(t('toast.nameTaken', { name }));
    el.editName.setAttribute('aria-invalid', 'true');
    el.editName.focus();
    return;
  }
  if (prizes) savePrizePictures();
  // Group switched off: the variants whose rows were removed go, exactly as a removed row does on a group save.
  const removed = members.filter((member) => member.id !== editing?.id);
  for (const member of removed) deleteProduct(member.name);
  // Deleting re-copies the product lists, so the edited product is found again (by id) in them.
  const editedId = editing?.id;
  const active = removed.length ? state.products.find((product) => product.id === editedId) : editingIndex >= 0 ? editing : undefined;
  if (removed.length) editing = active ?? state.productHistory.find((product) => product.id === editedId) ?? null;

  if (editing && originalName !== null) {
    // `group: undefined` (not left out) so ungrouping also clears the history copy; JSON drops it.
    Object.assign(editing, { name, price, cost, color, payments: [...selectedPayments], group: undefined, gacha: undefined, wheelSized: undefined, showOdds: undefined, weight: undefined, grandPrize: undefined, ...stockFields });
    if (active) {
      ensureProductHistory(editing, state.productHistory, originalName);
    } else {
      // An inactive product may still share its name with an active one from older data.
      const active = state.products.find((product) => product.name === originalName);
      if (active) Object.assign(active, editing);
    }
    renameSales(originalName, editing);
    saveProducts();
    saveSales();
    saveProductHistory();
    putOnSell([editing.id]);
    showToast(stock && stockFields.stock === 0 ? t('stock.savedSoldOut') : t('toast.saved', { name }));
  } else {
    // A new product gets a colour no tile uses yet.
    const newProduct = { id: generateUUID(), name, price, cost, color, payments: [...selectedPayments], ...stockFields };
    state.products.push(newProduct);
    ensureProductHistory(newProduct, state.productHistory);
    saveProducts();
    saveProductHistory();
    showToast(stock && stockFields.stock === 0 ? t('stock.savedSoldOut') : t('toast.added', { name }));
  }

  feedback('step');
  closeProductEditor();
}

/** Saving a hidden product puts it back on Sell. */
function putOnSell(ids: (string | undefined)[]) {
  const missing = state.productHistory.filter((product) => ids.includes(product.id) && !state.products.some((item) => item.id === product.id));
  if (!missing.length) return;
  state.products.push(...missing.map((product) => ({ ...product })));
  saveProducts();
}

const GROUP_ERRORS = { groupName: 'product.groupNameNeeded', noVariant: 'product.noVariant', twice: 'product.variantTwice', nameTaken: 'toast.nameTaken', groupTaken: 'product.groupTaken' } as const;

/** Points at what a refused group save is about: the group name, or the first empty or clashing variant. */
function markInvalid(error: keyof typeof GROUP_ERRORS, name: string) {
  const names = [...el.editVariants.querySelectorAll<HTMLInputElement>('.variant-row > input')];
  const clashing = names.filter((input) => groupedName(el.editGroup.value.trim(), input.value.trim()).slice(0, MAX_NAME).toLowerCase() === name.toLowerCase());
  const field = error === 'groupName' || error === 'groupTaken' ? el.editGroup : error === 'noVariant' ? names[0] : clashing[error === 'twice' ? 1 : 0];
  if (!field) return el.addVariantBtn.focus();
  field.setAttribute('aria-invalid', 'true');
  field.focus();
}

/** Saves every row as a variant of the group, all or nothing; a removed row's product is hidden exactly like Delete. */
function saveGroup(type: string, stock: boolean) {
  const color = pickedColor();
  const ids = new Set(members.map((member) => member.id));
  const plan = planGroup(el.editGroup.value, readRows(), { color, payments: selectedPayments, type, stock, gacha: gachaOn(), wheelSized: el.editSizedToggle.checked, showOdds: el.editOddsToggle.checked }, members, allProducts().filter((product) => !ids.has(product.id)));
  if (!plan.ok) {
    feedback('warn');
    showToast(t(GROUP_ERRORS[plan.error], { name: plan.name ?? '' }));
    markInvalid(plan.error, plan.name ?? '');
    return;
  }
  // Removed first, so a new row may take a removed variant's name.
  for (const product of plan.remove) deleteProduct(product.name);
  for (const product of plan.save) {
    const before = members.find((member) => member.id === product.id);
    if (!before) {
      state.products.push(product);
      state.productHistory.push({ ...product });
      continue;
    }
    const oldName = before.name;
    for (const list of [state.products, state.productHistory]) for (const item of list) if (item.id === product.id) {
      delete item.prizes;
      delete item.gacha;
      delete item.wheelSized;
      delete item.showOdds;
      delete item.weight;
      delete item.grandPrize;
      Object.assign(item, product);
    }
    renameSales(oldName, product);
  }
  putOnSell(plan.save.map((product) => product.id)); // before ordering, so a returning variant takes its place
  // The cards' order is the order on Sell, in the variant sheet and next time here.
  const order = plan.save.map((product) => product.id!);
  reorderByIds(state.products, order);
  reorderByIds(state.productHistory, order);
  saveProducts();
  saveProductHistory();
  saveSales();
  const group = plan.save[0].group ?? '';
  showToast(stock && plan.save.some(soldOut) ? t('stock.savedSoldOut') : t(members.length ? 'toast.saved' : 'toast.added', { name: group }));
  feedback('step');
  closeProductEditor();
}

/** Wires the editor's static controls once. `changed` runs after any save, removal or close. */
/** Puts the form in the shape the Gacha switch and look ask for: a wheel is a group, a capsule a single product. */
function applyGacha() {
  const on = el.editGachaToggle.checked;
  const wantGroup = on && look === 'wheel';
  if (wantGroup !== el.editGroupToggle.checked && (on || el.editGroupToggle.checked)) {
    el.editGroupToggle.checked = wantGroup;
    onGroupToggle(); // refuses to drop a group of several variants
    el.editGachaToggle.checked = on;
    if (el.editGroupToggle.checked !== wantGroup) look = 'wheel';
  } else feedback('step');
  if (on && look === 'wheel' && !el.editSpinPrice.value) el.editSpinPrice.value = money(readPrice());
  if (on && look === 'capsule' && !el.prizeList.firstChild) renderPrizes([]);
  showCategoryFields();
}

export function initProductEditor(changed: () => void) {
  onChange = changed;
  initColorPicker();
  for (const input of [el.editPrice, el.editCost]) {
    input.addEventListener('input', () => {
      input.value = formatInputNumber(input.value, currency());
      updatePreview();
    });
  }
  el.editName.addEventListener('input', () => {
    el.editName.removeAttribute('aria-invalid');
    updatePreview();
  });
  el.typeOptions.addEventListener('click', (event) => {
    const name = (event.target as HTMLElement).closest<HTMLElement>('.type-chip')?.dataset.value;
    if (name !== undefined) pickCategory(name);
  });
  el.editStock.addEventListener('input', () => (el.editStock.value = el.editStock.value.replace(/\D/g, '')));
  el.editGroup.addEventListener('input', () => {
    el.editGroup.removeAttribute('aria-invalid');
    updatePreview();
  });
  el.editGroupToggle.addEventListener('change', onGroupToggle);
  el.editGachaToggle.addEventListener('change', () => applyGacha());
  for (const type of ['input', 'click']) el.prizeList.addEventListener(type, () => showPrizeChances());
  el.prizeOpenBtn.addEventListener('click', () => {
    el.prizeSearch.value = '';
    searchPrizes();
    openSheet(el.prizeOverlay);
  });
  for (const button of [el.prizeCloseBtn, el.prizeDoneBtn]) button.addEventListener('click', () => closeSheet(el.prizeOverlay));
  el.prizeSearch.addEventListener('input', searchPrizes);
  el.gachaLook.addEventListener('click', (event) => {
    const value = (event.target as HTMLElement).closest<HTMLElement>('.type-chip')?.dataset.value;
    if (!value || value === look) return;
    look = value as typeof look;
    applyGacha();
  });
  el.editSpinPrice.addEventListener('input', () => (el.editSpinPrice.value = formatInputNumber(el.editSpinPrice.value, currency())));
  el.editVariants.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.inputMode === 'decimal') input.value = bare(input.value);
    input.removeAttribute('aria-invalid');
    updatePreview();
  });
  initTileDrag(el.editVariants, () => el.editVariants.children.length > 1, (_, to, row) => {
    const others = [...el.editVariants.children].filter((child) => child !== row);
    el.editVariants.insertBefore(row, others[to] ?? null);
    updatePreview();
  }, '.variant-row', 'input, .variant-remove');
  el.addVariantBtn.addEventListener('click', () => {
    const row = variantRow();
    el.editVariants.append(row);
    row.querySelector('input')?.focus();
    feedback('step');
  });
  wireHold(el.removeProductBtn, () => removeEditedProduct(false), () => removeEditedProduct(true));
  el.saveProductBtn.addEventListener('click', () => saveEditedProduct());
  el.editPayments.addEventListener('click', onPaymentOptionClick);
  el.closeEditBtn.addEventListener('click', leaveProductEditor);
}

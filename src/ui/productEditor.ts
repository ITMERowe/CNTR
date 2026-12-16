// Add / edit / remove a product, or a whole group of variants (Group switch on).
import { ensureProductHistory, generateUUID } from '../data';
import { feedback } from '../feedback';
import { CURRENCY_SYMBOLS, formatInputNumber, parseCurrencyInput, chipInk } from '../formatters';
import { DEFAULT_PAYMENTS, PAYMENT_METHODS, paymentClass, productPayments, togglePayment } from '../payments';
import { deleteProduct, renameSales, saveProductHistory, saveProducts, saveSales, state } from '../state';
import { loadSettings, roomFor } from '../storage';
import { initTileDrag } from './tileDrag';
import { closeColorPicker, getPickerColor, initColorPicker, movePicker, setPickerColor } from './colorPicker';
import { activeScreenId, el, openConfirmModal, openScreen, showToast, wireHold, holdFill } from './dom';
import { createIconElement } from './icons';
import { t } from '../i18n';
import { MAX_NAME } from '../backup';
import { groupedName, groupMembers, planGroup, reorderByIds, shortName, ungroup, variantLabel, type VariantRow } from '../groups';
import { GENERAL, placedName } from '../categories';
import { soldOut, stockView } from '../stock';
import type { Product } from '../types';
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
    el.editVariants.replaceChildren(...members.map((member) => variantRow({ id: member.id, variant: variantLabel(member), price: member.price, cost: member.cost, stock: member.stock, image: member.image })));
    setGroupMode(members.length > 0);
  } else {
    el.editVariants.replaceChildren();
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
  for (const row of el.editVariants.children) showCells(row);
}

function showCells(row: Element) {
  const [, price, cost, stock] = row.querySelectorAll('input');
  price.hidden = onePrice() !== undefined;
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
  if (!el.editGroupToggle.checked) return JSON.stringify([el.editName.value, el.editPrice.value, el.editCost.value, el.editStock.value, ...shared]);
  const rows = readRows().filter((row) => row.id || row.variant.trim() || row.price || row.cost || row.stock || row.image);
  return JSON.stringify([el.editGroup.value, rows, ...shared]);
}

function setGroupMode(on: boolean) {
  el.editGroupToggle.checked = on;
  el.productFields.hidden = on;
  el.groupNameField.hidden = el.variantsField.hidden = !on;
  el.removeProductBtn.hidden = !(editedProduct() || members.length);
  el.removeProductBtn.title = t(on ? 'product.holdDeleteGroup' : 'product.holdDelete');
  el.removeProductBtn.setAttribute('aria-label', el.removeProductBtn.title);
}

/** The picture is shrunk before it is stored: the lists live in the database and in every backup. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.8);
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
    choose.replaceChildren(value ? Object.assign(document.createElement('img'), { src: value, alt: '' }) : createIconElement('plus'));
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
  numbers.append(
    labelled(priceLabel, input(bare(row.price || ''), priceLabel, true, t('product.freePlaceholder'))),
    labelled(costLabel, input(bare(row.cost || ''), costLabel, true, '0')),
    labelled(t('stock.stock'), stock),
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
    const [variant, price, cost, stock] = [...div.querySelectorAll('input')].map((input) => input.value);
    return { id: (div as HTMLElement).dataset.id, image: (div as HTMLElement).dataset.image, variant, price: fixed ?? (parseCurrencyInput(price, currency()) || 0), cost: fixedCost ?? (parseCurrencyInput(cost, currency()) || 0), ...(stocked && { stock: count(stock) }) };
  });
}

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

/** The one place a product (or a whole group) is deleted for good (the Products list only hides it from the counter).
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
  const stockFields = { type: placed.type, stock: stock ? count(el.editStock.value) : editing?.stock };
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
  // Group switched off: the variants whose rows were removed go, exactly as a removed row does on a group save.
  const removed = members.filter((member) => member.id !== editing?.id);
  for (const member of removed) deleteProduct(member.name);
  // Deleting re-copies the product lists, so the edited product is found again (by id) in them.
  const editedId = editing?.id;
  const active = removed.length ? state.products.find((product) => product.id === editedId) : editingIndex >= 0 ? editing : undefined;
  if (removed.length) editing = active ?? state.productHistory.find((product) => product.id === editedId) ?? null;

  if (editing && originalName !== null) {
    // `group: undefined` (not left out) so ungrouping also clears the history copy; JSON drops it.
    Object.assign(editing, { name, price, cost, color, payments: [...selectedPayments], group: undefined, ...stockFields });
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
  const plan = planGroup(el.editGroup.value, readRows(), { color, payments: selectedPayments, type, stock }, members, allProducts().filter((product) => !ids.has(product.id)));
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
    for (const list of [state.products, state.productHistory]) for (const item of list) if (item.id === product.id) Object.assign(item, product);
    renameSales(oldName, product);
  }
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

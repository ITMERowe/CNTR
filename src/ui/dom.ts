import { createIconElement } from './icons';
// Static elements from index.html and the shared UI chrome: toast, confirm dialog, scroll lock, navigation.
import { state } from '../state';
import { t } from '../i18n';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export const el = {
  grid: byId<HTMLDivElement>('grid'),
  typeChips: byId<HTMLDivElement>('typeChips'),
  bundleSwitches: byId<HTMLDivElement>('bundleSwitches'),
  bundleBar: byId<HTMLDivElement>('bundleBar'),
  // Categories (Products tab) and the Category screen
  addCategoryBtn: byId<HTMLButtonElement>('addCategoryBtn'),
  categoryEditTitle: byId<HTMLHeadingElement>('categoryEditTitle'),
  closeCategoryBtn: byId<HTMLButtonElement>('closeCategoryBtn'),
  categoryName: byId<HTMLInputElement>('categoryName'),
  categoryColorSlot: byId<HTMLDivElement>('categoryColorSlot'),
  categoryCounting: byId<HTMLDivElement>('categoryCounting'),
  categoryPricing: byId<HTMLDivElement>('categoryPricing'),
  categoryPriceField: byId<HTMLDivElement>('categoryPriceField'),
  categoryCostLabel: byId<HTMLSpanElement>('categoryCostLabel'),
  categoryCost: byId<HTMLInputElement>('categoryCost'),
  categoryPriceLabel: byId<HTMLSpanElement>('categoryPriceLabel'),
  categoryPrice: byId<HTMLInputElement>('categoryPrice'),
  categoryBundleField: byId<HTMLDivElement>('categoryBundleField'),
  categoryBundleOn: byId<HTMLInputElement>('categoryBundleOn'),
  categoryBundleBody: byId<HTMLDivElement>('categoryBundleBody'),
  categoryBundles: byId<HTMLDivElement>('categoryBundles'),
  addBundleBtn: byId<HTMLButtonElement>('addBundleBtn'),
  saveCategoryBtn: byId<HTMLButtonElement>('saveCategoryBtn'),
  deleteCategoryBtn: byId<HTMLButtonElement>('deleteCategoryBtn'),
  moveCategoryOverlay: byId<HTMLDivElement>('moveCategoryOverlay'),
  moveCategoryText: byId<HTMLParagraphElement>('moveCategoryText'),
  moveCategoryList: byId<HTMLDivElement>('moveCategoryList'),
  moveCategoryCloseBtn: byId<HTMLButtonElement>('moveCategoryCloseBtn'),
  moveCategoryCancelBtn: byId<HTMLButtonElement>('moveCategoryCancelBtn'),
  restockOverlay: byId<HTMLDivElement>('restockOverlay'),
  restockTitle: byId<HTMLHeadingElement>('restockTitle'),
  restockInput: byId<HTMLInputElement>('restockInput'),
  restockAddBtn: byId<HTMLButtonElement>('restockAddBtn'),
  restockCancelBtn: byId<HTMLButtonElement>('restockCancelBtn'),
  restockCloseBtn: byId<HTMLButtonElement>('restockCloseBtn'),
  importProductsBtn: byId<HTMLButtonElement>('importProductsBtn'),
  typeField: byId<HTMLDivElement>('typeField'),
  typeOptions: byId<HTMLDivElement>('typeOptions'),
  stockField: byId<HTMLLabelElement>('stockField'),
  editStock: byId<HTMLInputElement>('editStock'),
  groupNameLabel: byId<HTMLSpanElement>('groupNameLabel'),
  sellTitle: byId<HTMLHeadingElement>('sellTitle'),
  stats: byId<HTMLDivElement>('stats'),
  toast: byId<HTMLDivElement>('toast'),
  openProductEdit: byId<HTMLButtonElement>('openProductEdit'),
  addOverlay: byId<HTMLDivElement>('addOverlay'),
  addCloseBtn: byId<HTMLButtonElement>('addCloseBtn'),
  addProductChoice: byId<HTMLButtonElement>('addProductChoice'),
  pastEventsOverlay: byId<HTMLDivElement>('pastEventsOverlay'),
  pastEventsCloseBtn: byId('pastEventsCloseBtn'),
  allEventsList: byId('allEventsList'),
  variantOverlay: byId<HTMLDivElement>('variantOverlay'),
  variantTitle: byId<HTMLHeadingElement>('variantTitle'),
  variantCloseBtn: byId<HTMLButtonElement>('variantCloseBtn'),
  variantList: byId<HTMLDivElement>('variantList'),
  productsAddBtn: byId<HTMLButtonElement>('productsAddBtn'),
  sellMenuBtn: byId<HTMLButtonElement>('sellMenuBtn'),
  sellMenu: byId<HTMLDivElement>('sellMenu'),
  sellSearchBtn: byId<HTMLButtonElement>('sellSearchBtn'),
  sellSearch: byId<HTMLDivElement>('sellSearch'),
  sellSearchInput: byId<HTMLInputElement>('sellSearchInput'),
  searchNone: byId<HTMLParagraphElement>('searchNone'),
  autoSortToggle: byId<HTMLInputElement>('autoSortToggle'),
  soldOutLastToggle: byId<HTMLInputElement>('soldOutLastToggle'),
  compactTilesToggle: byId<HTMLInputElement>('compactTilesToggle'),
  // Product editor
  productEditTitle: byId<HTMLHeadingElement>('productEditTitle'),
  closeEditBtn: byId<HTMLButtonElement>('closeEditBtn'),
  removeProductBtn: byId<HTMLButtonElement>('removeProductBtn'),
  editName: byId<HTMLInputElement>('editName'),
  editGroup: byId<HTMLInputElement>('editGroup'),
  gachaOptions: byId<HTMLDivElement>('gachaOptions'),
  editSizedToggle: byId<HTMLInputElement>('editSizedToggle'),
  editOddsToggle: byId<HTMLInputElement>('editOddsToggle'),
  gachaLookRow: byId<HTMLDivElement>('gachaLookRow'),
  gachaLook: byId<HTMLDivElement>('gachaLook'),
  prizeOpenBtn: byId<HTMLButtonElement>('prizeOpenBtn'),
  prizeSummary: byId<HTMLSpanElement>('prizeSummary'),
  prizeSearch: byId<HTMLInputElement>('prizeSearch'),
  prizeOverlay: byId<HTMLDivElement>('prizeOverlay'),
  prizeCloseBtn: byId<HTMLButtonElement>('prizeCloseBtn'),
  prizeDoneBtn: byId<HTMLButtonElement>('prizeDoneBtn'),
  prizeField: byId<HTMLDivElement>('prizeField'),
  prizeList: byId<HTMLDivElement>('prizeList'),
  editGachaToggle: byId<HTMLInputElement>('editGachaToggle'),
  spinPriceField: byId<HTMLLabelElement>('spinPriceField'),
  spinPriceLabel: byId<HTMLSpanElement>('spinPriceLabel'),
  editSpinPrice: byId<HTMLInputElement>('editSpinPrice'),
  editGroupToggle: byId<HTMLInputElement>('editGroupToggle'),
  productFields: byId<HTMLElement>('productFields'),
  groupNameField: byId<HTMLElement>('groupNameField'),
  variantsField: byId<HTMLElement>('variantsField'),
  editVariants: byId<HTMLDivElement>('editVariants'),
  addVariantBtn: byId<HTMLButtonElement>('addVariantBtn'),
  editPriceField: byId<HTMLLabelElement>('editPriceField'),
  editPriceLabel: byId<HTMLElement>('editPriceLabel'),
  editPrice: byId<HTMLInputElement>('editPrice'),
  editCostLabel: byId<HTMLElement>('editCostLabel'),
  editCost: byId<HTMLInputElement>('editCost'),
  saveProductBtn: byId<HTMLButtonElement>('saveProductBtn'),
  editPayments: byId<HTMLDivElement>('editPayments'),
  // Colour picker
  colorField: byId<HTMLDivElement>('colorField'),
  editColorHex: byId<HTMLSpanElement>('editColorHex'),
  editPreviewName: byId<HTMLSpanElement>('editPreviewName'),
  editPreviewPrice: byId<HTMLSpanElement>('editPreviewPrice'),
  editColorHexInput: byId<HTMLInputElement>('editColorHexInput'),
  colorPickerMenu: byId<HTMLDivElement>('colorPickerMenu'),
  pickerSurface: byId<HTMLDivElement>('pickerSurface'),
  pickerSurfaceThumb: byId<HTMLDivElement>('pickerSurfaceThumb'),
  hueSlider: byId<HTMLDivElement>('hueSlider'),
  hueThumb: byId<HTMLDivElement>('hueThumb'),
  hueValue: byId<HTMLSpanElement>('hueValue'),
  // Report screens
  eventReport: byId<HTMLDivElement>('eventCard'),
  historyRecentSales: byId<HTMLDivElement>('historyRecentPurchase'),
  pastEventList: byId<HTMLDivElement>('pastEventList'),
  pastEventCard: byId<HTMLDivElement>('pastEventCard'),
  pastEventTitle: byId<HTMLHeadingElement>('pastEventTitle'),
  pastEventBackBtn: byId<HTMLButtonElement>('pastEventBackBtn'),
  pastEventEditBtn: byId<HTMLButtonElement>('pastEventEditBtn'),
  pastEventDeleteBtn: byId<HTMLButtonElement>('pastEventDeleteBtn'),
  pastEventEditBar: byId<HTMLDivElement>('pastEventEditBar'),
  pastEventSaveBtn: byId<HTMLButtonElement>('pastEventSaveBtn'),
  pastEventCancelBtn: byId<HTMLButtonElement>('pastEventCancelBtn'),
  compareEventsBtn: byId<HTMLButtonElement>('compareEventsBtn'),
  compareEventCard: byId<HTMLDivElement>('compareEventCard'),
  compareEventBackBtn: byId<HTMLButtonElement>('compareEventBackBtn'),
  // Settings and its sub-screens
  currencySelect: byId<HTMLSelectElement>('currencySelect'),
  compactMoneyToggle: byId<HTMLInputElement>('compactMoneyToggle'),
  newDayToggle: byId<HTMLInputElement>('newDayToggle'),
  soundToggle: byId<HTMLInputElement>('soundToggle'),
  themeToggle: byId<HTMLInputElement>('themeToggle'),
  languageSelect: byId<HTMLSelectElement>('languageSelect'),
  openAboutMenuBtn: byId<HTMLButtonElement>('openAboutMenuBtn'),
  startTutorialBtn: byId<HTMLButtonElement>('startTutorialBtn'),
  aboutBackBtn: byId<HTMLButtonElement>('aboutBackBtn'),
  aboutVersion: byId<HTMLSpanElement>('aboutVersion'),
  productHistoryList: byId<HTMLDivElement>('productHistoryList'),
  // Backup
  exportBackupBtn: byId<HTMLButtonElement>('exportBackupBtn'),
  exportCsvBtn: byId<HTMLButtonElement>('exportCsvBtn'),
  restoreBackupBtn: byId<HTMLButtonElement>('restoreBackupBtn'),
  restoreFileInput: byId<HTMLInputElement>('restoreFileInput'),
  lastBackupText: byId<HTMLElement>('lastBackupText'),
  storageAlert: byId<HTMLParagraphElement>('storageAlert'),
  // Save / rename dialog
  saveModalOverlay: byId<HTMLDivElement>('saveModalOverlay'),
  saveModalTitle: byId<HTMLHeadingElement>('saveModalTitle'),
  saveModalText: byId<HTMLParagraphElement>('saveModalText'),
  saveModalInput: byId<HTMLInputElement>('saveModalInput'),
  saveModalSaveBtn: byId<HTMLButtonElement>('saveModalSaveBtn'),
  saveModalCancelBtn: byId<HTMLButtonElement>('saveModalCancelBtn'),
  saveModalCloseBtn: byId<HTMLButtonElement>('saveModalCloseBtn'),
  // Compare dialog
  compareModalOverlay: byId<HTMLDivElement>('compareModalOverlay'),
  compareModalTitle: byId<HTMLHeadingElement>('compareModalTitle'),
  compareModalList: byId<HTMLDivElement>('compareModalList'),
  compareModalConfirmBtn: byId<HTMLButtonElement>('compareModalConfirmBtn'),
  compareModalCancelBtn: byId<HTMLButtonElement>('compareModalCancelBtn'),
  compareModalCloseBtn: byId<HTMLButtonElement>('compareModalCloseBtn'),
  // Expense dialog
  expenseModalOverlay: byId<HTMLDivElement>('expenseModalOverlay'),
  expenseModalTitle: byId<HTMLHeadingElement>('expenseModalTitle'),
  expenseModalCloseBtn: byId<HTMLButtonElement>('expenseModalCloseBtn'),
  expenseModalCancelBtn: byId<HTMLButtonElement>('expenseModalCancelBtn'),
  eventCostName: byId<HTMLInputElement>('eventCostName'),
  eventCostAmount: byId<HTMLInputElement>('eventCostAmount'),
  addCostBtn: byId<HTMLButtonElement>('addCostBtn'),
  expenseProductsField: byId<HTMLDivElement>('expenseProductsField'),
  expenseProducts: byId<HTMLDivElement>('expenseProducts'),
  expenseProductsToggle: byId<HTMLInputElement>('expenseProductsToggle'),
  expenseProductsBody: byId<HTMLDivElement>('expenseProductsBody'),
  // Confirm dialog
  confirmModalOverlay: byId<HTMLDivElement>('confirmModalOverlay'),
  confirmModalTitle: byId<HTMLHeadingElement>('confirmModalTitle'),
  confirmModalMessage: byId<HTMLParagraphElement>('confirmModalMessage'),
  confirmModalCloseBtn: byId<HTMLButtonElement>('confirmModalCloseBtn'),
  confirmModalCancelBtn: byId<HTMLButtonElement>('confirmModalCancelBtn'),
  confirmModalConfirmBtn: byId<HTMLButtonElement>('confirmModalConfirmBtn'),
};

let toastTimer: number | undefined;

/** Long enough to read; a per-sale toast passes a shorter time so a rush doesn't pile them up. */
export function showToast(message: string, ms = 3000) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), ms);
}

let sheetReturnFocus: HTMLElement | null = null;

/** Opens a `.sheet-overlay`: blocks the page behind it (tabs, header, content) and moves focus into the sheet. */
export function openSheet(overlay: HTMLElement) {
  sheetReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  overlay.classList.add('open');
  for (const blocked of document.querySelectorAll<HTMLElement>('.app > header, .app > main, .app > nav')) blocked.inert = true;
  // Cancel (the safe action), not the first input or the primary/destructive button.
  const sheet = overlay.querySelector<HTMLElement>('.sheet');
  if (sheet) sheet.tabIndex = -1; // focusable, so a sheet without Cancel still takes focus
  // preventScroll: Cancel sits at the bottom; a long sheet must still open at its top (title and first fields).
  (sheet?.querySelector<HTMLElement>('.sheet-actions .btn-secondary') ?? sheet)?.focus({ preventScroll: true });
  if (sheet) {
    sheet.scrollTop = 0;
    updateSheetFade(sheet);
  }
}

/** Fades a sheet's top/bottom edge while there is more to scroll that way (`.fade-top` / `.fade-bottom` on its overlay). */
function updateSheetFade(sheet: HTMLElement) {
  const below = sheet.scrollHeight - sheet.clientHeight - sheet.scrollTop;
  sheet.parentElement!.classList.toggle('fade-top', sheet.scrollTop > 1);
  sheet.parentElement!.classList.toggle('fade-bottom', below > 1);
}

/** Keeps every sheet's scroll fade current: on scroll, and when it or its content changes size (lists growing, rotation, keyboard). */
export function wireSheetFade() {
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) updateSheetFade(entry.target.closest<HTMLElement>('.sheet')!);
  });
  for (const sheet of document.querySelectorAll<HTMLElement>('.sheet')) {
    sheet.addEventListener('scroll', () => updateSheetFade(sheet), { passive: true });
    observer.observe(sheet);
    for (const child of sheet.children) observer.observe(child);
  }
}

/** A card's × fills the card: draws each field's outline inside that fill, where the fields are now. */
function outlineFields(button: HTMLElement) {
  const card = button.closest<HTMLElement>('.variant-row, .bundle-row');
  const fill = button.querySelector('.hold-fill');
  if (!card || !fill || button.parentElement !== card) return; // not the picture's own small ×
  fill.querySelectorAll('.hold-field').forEach((box) => box.remove());
  const origin = card.getBoundingClientRect();
  for (const field of card.querySelectorAll<HTMLElement>('.input')) {
    if (!field.offsetWidth) continue;
    const rect = field.getBoundingClientRect();
    // A variant's fields have a clear border above and below (the tap area): outline what is seen.
    const edge = parseFloat(getComputedStyle(field).borderTopColor.endsWith(', 0)') ? getComputedStyle(field).borderTopWidth : '0');
    const box = Object.assign(document.createElement('i'), { className: 'hold-field' });
    Object.assign(box.style, {
      left: `${rect.left - origin.left - card.clientLeft}px`,
      top: `${rect.top - origin.top - card.clientTop + edge}px`,
      width: `${rect.width}px`,
      height: `${rect.height - 2 * edge}px`,
    });
    fill.append(box);
  }
}

/** How long a delete button must be held (matches --dur-hold in style.css). */
export const HOLD_MS = 700;
let holdTimer = 0;

/**
 * Hold to delete, as event handlers for a `.hold-delete` button (spread them in JSX, or wire with wireHold).
 * A press fills the button (`.holding`) and runs `onHeld` after HOLD_MS; letting go early, sliding off or scrolling empties it.
 * A click with no press behind it (keyboard Enter/Space, a screen reader: `detail` 0) runs `onAsk`, the confirm dialog, instead.
 */
export function holdToDelete(onHeld: () => void, onAsk: () => void) {
  const stop = (event: PointerEvent) => {
    const button = event.currentTarget as HTMLElement;
    if (!button.classList.contains('holding')) return;
    button.classList.remove('holding');
    window.clearTimeout(holdTimer);
    if (event.type === 'pointerup') showToast(t('hold.hint')); // a plain tap: say how it works
  };
  return {
    onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return;
      const button = event.currentTarget as HTMLElement;
      // Touch captures the pointer to the button; release it so sliding off fires pointerleave and cancels.
      if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
      outlineFields(button);
      button.classList.add('holding');
      window.clearTimeout(holdTimer);
      holdTimer = window.setTimeout(() => {
        button.classList.remove('holding');
        onHeld();
      }, HOLD_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick(event: MouseEvent) {
      if (event.detail === 0) onAsk();
    },
    onContextMenu(event: Event) {
      event.preventDefault(); // Android's long-press menu would end the hold
    },
  };
}

/** The red copy of the icon that a hold wipes in, for buttons built in code. */
export function holdFill() {
  const fill = Object.assign(document.createElement('span'), { className: 'hold-fill' });
  fill.setAttribute('aria-hidden', 'true');
  fill.append(createIconElement('close'));
  return fill;
}

/** holdToDelete for a plain DOM button. */
export function wireHold(button: HTMLElement, onHeld: () => void, onAsk: () => void) {
  for (const [name, handler] of Object.entries(holdToDelete(onHeld, onAsk))) button.addEventListener(name.slice(2).toLowerCase(), handler as EventListener);
}

/** Closes a sheet opened with openSheet: unblocks the page and returns focus to what opened it. */
export function closeSheet(overlay: HTMLElement) {
  overlay.classList.remove('open');
  for (const blocked of document.querySelectorAll<HTMLElement>('.app > header, .app > main, .app > nav')) blocked.inert = false;
  sheetReturnFocus?.focus();
  sheetReturnFocus = null;
}

/** Asks before a destructive action; `onConfirm` runs only if the user confirms. `onClose` runs however it closes (before `onConfirm`). */
export function openConfirmModal(message: string, confirmLabel: string, onConfirm: () => void, { title, danger = true, cancelLabel = t('cancel'), onClose }: { title: string; danger?: boolean; cancelLabel?: string; onClose?: () => void }) {
  const { confirmModalOverlay: overlay, confirmModalConfirmBtn: confirmBtn } = el;
  el.confirmModalTitle.textContent = title;
  el.confirmModalMessage.textContent = message;
  confirmBtn.textContent = confirmLabel;
  confirmBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
  el.confirmModalCancelBtn.textContent = cancelLabel;
  el.confirmModalCancelBtn.hidden = false;
  openSheet(overlay);

  const close = () => {
    closeSheet(overlay);
    overlay.onclick = confirmBtn.onclick = el.confirmModalCancelBtn.onclick = el.confirmModalCloseBtn.onclick = null;
    onClose?.();
  };
  confirmBtn.onclick = () => {
    close();
    onConfirm();
  };
  el.confirmModalCancelBtn.onclick = close;
  el.confirmModalCloseBtn.onclick = close;
  overlay.onclick = (event) => {
    if (event.target === overlay) close();
  };
}

/** A message that must not vanish like a toast (errors, results). One Close button; `onClose` runs however it closes. */
export function showMessage(title: string, message: string, onClose?: () => void) {
  openConfirmModal(message, t('close'), () => {}, { title, danger: false, onClose });
  el.confirmModalCancelBtn.hidden = true;
}

let savedBodyScroll = 0;
let bodyScrollLocked = false;

export function lockBodyScroll() {
  if (bodyScrollLocked) return;
  bodyScrollLocked = true;
  savedBodyScroll = window.scrollY || document.documentElement.scrollTop || 0;
  Object.assign(document.body.style, { position: 'fixed', top: `-${savedBodyScroll}px`, left: '0', right: '0', width: '100%' });
}

export function unlockBodyScroll() {
  if (!bodyScrollLocked) return;
  bodyScrollLocked = false;
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
  window.scrollTo(0, savedBodyScroll);
  savedBodyScroll = 0;
}

export function activeScreenId() {
  return document.querySelector('.screen.active')?.id ?? 'salesScreen';
}

/** Shows the header buttons that make sense for `screenId`. */
export function updateHeaderActions(screenId = activeScreenId()) {
  // The fixed header row is Sell's page header; every other screen has its own in the page, in the same place.
  el.sellTitle.parentElement!.hidden = screenId !== 'salesScreen';
  if (screenId !== 'salesScreen') closeSellMenu();
}

export function closeSellMenu() {
  // Focus inside the menu would be lost when it hides (Escape, Android back): hand it back to the ⋮ button.
  if (el.sellMenu.contains(document.activeElement)) el.sellMenuBtn.focus();
  el.sellMenu.hidden = true;
  el.sellMenuBtn.setAttribute('aria-expanded', 'false');
}

// Sub-screens highlight the bottom-nav tab they belong to.
const PARENT_TAB: Record<string, string> = {
  pastEventScreen: 'historyScreen',
  compareEventScreen: 'historyScreen',
  aboutScreen: 'settingsScreen',
  categoryEditScreen: 'productHistoryScreen',
};

// The entrance animation plays once per screen, not on every tab switch back to it.
const enteredScreens = new Set<string>([document.querySelector('.screen.active')?.id ?? 'salesScreen']);
// Screens that show new content each time they open (another event, another product): their entrances play every time.
const OPENS_FRESH = new Set(['pastEventScreen', 'compareEventScreen', 'productEditScreen', 'categoryEditScreen']);

let productListOrder: string[] | null = null;

/** Product order frozen while the Products screen is open, so toggling a product doesn't move rows. */
export function getProductListOrder() {
  return productListOrder;
}

/** The only way to change screens: also sets the tab highlight, stats bar and header buttons. */
export function openScreen(screenId: string) {
  // Every page opens at its top, not at the previous page's scroll position. The pages scroll inside .content.
  if (screenId !== activeScreenId()) {
    document.querySelector('.content')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  // A screen once left plays no item entrances again: display:none → block would replay them on every return (style.css .entered).
  const leaving = document.querySelector('.screen.active');
  if (leaving && leaving.id !== screenId && !OPENS_FRESH.has(leaving.id)) leaving.classList.add('entered');
  document.querySelectorAll<HTMLElement>('.screen').forEach((screen) => screen.classList.toggle('active', screen.id === screenId));
  const enteringScreen = document.getElementById(screenId);
  if (enteringScreen) enteringScreen.style.animation = enteredScreens.has(screenId) ? 'none' : '';
  // Focus was on something now hidden (Back, a row): keyboard and screen readers carry on from the new screen.
  if (enteringScreen && document.activeElement?.closest('.screen:not(.active)')) enteringScreen.focus({ preventScroll: true });
  if (!OPENS_FRESH.has(screenId)) enteredScreens.add(screenId);
  document.dispatchEvent(new Event('screenchange'));
  productListOrder = screenId === 'productHistoryScreen' ? state.productHistory.map((product) => product.name) : null;

  const tab = document.querySelector(`.tabbar .tab[data-tab="${screenId}"]`) ? screenId : PARENT_TAB[screenId];
  if (tab) {
    // Which way the tab pill travels, so its leading edge moves first (style.css, squash and stretch).
    const tabs = [...document.querySelectorAll<HTMLElement>('.tabbar .tab')];
    const from = tabs.findIndex((button) => button.classList.contains('active'));
    const to = tabs.findIndex((button) => button.getAttribute('data-tab') === tab);
    document.querySelector<HTMLElement>('.tabbar')!.dataset.dir = from < 0 || from === to ? '' : to > from ? 'right' : 'left';
    tabs.forEach((button, i) => {
      button.classList.toggle('active', i === to);
      if (i === to) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }
  el.stats.style.display = screenId === 'salesScreen' ? '' : 'none';
  updateHeaderActions(screenId);
}

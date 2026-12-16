// Settings and Products: order of sections, product summary, counter/hidden sections, row tap to edit, delete only in the editor.
import { URL, checks, launch, run, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const load = async () => { await page.goto(URL); await sleep(1200); };

await load();
await run(page, `
  localStorage.clear();
  localStorage.cntrProducts = JSON.stringify([
    { name: 'Gacha', price: 25000, cost: 12000, color: '#f76495' },
    { name: 'Pin', price: 5000, cost: 1000, color: '#31b500', payments: ['E-wallet'] },
  ]);
  localStorage.cntrProductHistory = JSON.stringify([{ name: 'Old badge', price: 8000, cost: 3000, color: '#5f6d77' }]);
`);
await load();

const H = `
  const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
  const tab = (id) => document.querySelector('.tabbar .tab[data-tab="' + id + '"]').click();
  const stored = (key) => JSON.parse(localStorage.getItem(key) ?? 'null');
  const rows = (section) => [...document.querySelectorAll('#productHistoryList [data-section="' + section + '"] .product-edit-btn')].map((b) => b.dataset.name);
`;

// 1. Settings order: Products first, Backup second to last, About last; the Products row summarises the counter
const settings = await run(page, `${H}
  tab('settingsScreen');
  const groups = [...document.querySelectorAll('#settingsScreen .group')].map((g) => g.dataset.group);
  return { groups, lastBackup: document.getElementById('lastBackupText').textContent };
`);
check('Settings order: Event, Money, Looks, Sound, Sales data, Backup, About', settings.groups.join() === 'event,money,looks,sound,sales,backup,about', settings.groups);

// Looks: a fresh install resolves the theme from the phone once and saves it; after that the toggle is all that matters
const themeNow = () => page.evaluate(() => document.documentElement.dataset.theme);
await page.emulateMedia({ colorScheme: 'light' });
await run(page, `localStorage.clear()`);
await load();
const fresh = { theme: await themeNow(), stored: await run(page, `${H}return stored('cntrSettings').theme;`) };
await page.emulateMedia({ colorScheme: 'dark' });
await sleep(150);
const afterPhoneChange = await themeNow();
const toggled = await run(page, `${H}
  tab('settingsScreen');
  await wait();
  const before = { checked: document.getElementById('themeToggle').checked, label: document.getElementById('themeLabel').textContent };
  document.getElementById('themeToggle').click();
  const knob = () => document.querySelector('#themeToggle + .switch-track').getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length;
  const knobOnTap = knob();
  const track = document.querySelector('#themeToggle + .switch-track');
  const moving = track.getAnimations({ subtree: true });
  moving.forEach((a) => { a.pause(); a.currentTime = 100; });
  const knobStretch = new DOMMatrix(getComputedStyle(track, '::before').transform).a;
  const knobLeft = parseFloat(getComputedStyle(track, '::before').left);
  moving.forEach((a) => a.play());
  const early = document.documentElement.dataset.reveal ?? null;
  await wait(340);
  const during = { reveal: document.documentElement.dataset.reveal ?? null, colourTransitions: document.getAnimations().filter((a) => a instanceof CSSTransition).length };
  const x = parseFloat(document.documentElement.style.getPropertyValue('--reveal-x'));
  const r = parseFloat(document.documentElement.style.getPropertyValue('--reveal-r'));
  await wait(600);
  tab('eventScreen');
  tab('settingsScreen');
  return { before, knobOnTap, knobStretch, knobLeft, knobOnOpen: knob(), early, during, after: { checked: document.getElementById('themeToggle').checked }, stored: stored('cntrSettings').theme, revealAfter: document.documentElement.dataset.reveal ?? null, x, r };
`);
check('a fresh install resolves the theme from the phone (light) and saves it, not "system"', fresh.theme === 'light' && fresh.stored === 'light', fresh);
check('once resolved, the app does not keep following the phone', afterPhoneChange === 'light', afterPhoneChange);
check('the Dark theme switch turns dark on and saves the choice', !toggled.before.checked && toggled.before.label === 'Dark theme' && toggled.after.checked && toggled.stored === 'dark', toggled);
check('going dark shrinks the light page into the switch, sized to reach the far corner', toggled.during.reveal === 'shrink' && toggled.x > 0 && toggled.r > toggled.x, toggled);
check('the circle waits for the knob to land, nothing eases under it, and transitions come back after', toggled.early === null && toggled.during.colourTransitions === 0 && toggled.revealAfter === null, toggled);
check('a switch stretches mid-slide on a tap, and not when its screen opens', toggled.knobOnTap === 1 && toggled.knobStretch > 1.2 && toggled.knobLeft > 3 && toggled.knobLeft < 21 && toggled.knobOnOpen === 0, toggled);

// Restore the product data cleared above, for the Products tests below.
await run(page, `
  localStorage.cntrProducts = JSON.stringify([
    { name: 'Gacha', price: 25000, cost: 12000, color: '#f76495' },
    { name: 'Pin', price: 5000, cost: 1000, color: '#31b500', payments: ['E-wallet'] },
  ]);
  localStorage.cntrProductHistory = JSON.stringify([{ name: 'Old badge', price: 8000, cost: 3000, color: '#5f6d77' }]);
`);
await load();
await run(page, `${H}tab('settingsScreen');`);

// Sound effects: on by default, a sale plays one tone; switched off, a sale is silent and the choice is saved
const sound = await run(page, `${H}
  let tones = 0;
  const Real = window.OscillatorNode;
  window.OscillatorNode = class extends Real { constructor(...args) { super(...args); tones++; } };
  const toggle = document.getElementById('soundToggle');
  const onByDefault = toggle.checked;
  tab('salesScreen');
  const sell = () => document.querySelector('.tile[data-product="Gacha"] [data-payment="Cash"][data-action="plus"]').click();
  sell();
  const onTones = tones;
  tab('settingsScreen');
  toggle.click();
  tones = 0;
  tab('salesScreen');
  sell();
  const offTones = tones;
  await wait();
  const saved = stored('cntrSettings').sound;
  tab('settingsScreen');
  toggle.click(); // back on
  window.OscillatorNode = Real;
  return { onByDefault, onTones, offTones, saved };
`);
check('Sound effects is on by default and a sale plays one soft tone', sound.onByDefault && sound.onTones === 1, sound);
check('with Sound effects off a sale is silent, and the choice is saved', sound.offTones === 0 && sound.saved === false, sound);
check('Backup shows the last backup plainly ("Never" before the first)', settings.lastBackup === 'Never', settings.lastBackup);

// 2. Products: two sections, rows show price, profit and methods; no delete button on rows
const list = await run(page, `${H}
  tab('productHistoryScreen');
  await wait();
  const pin = document.querySelector('.product-edit-btn[data-name="Pin"]').closest('.product-item');
  return {
    counter: rows('counter'), hidden: rows('hidden'),
    heads: [...document.querySelectorAll('#productHistoryList .product-section-title')].map((h) => h.textContent),
    pinText: pin.textContent, deleteButtons: document.querySelectorAll('#productHistoryList .product-delete-btn, #productHistoryList .icon-btn-danger').length,
    addButton: !document.getElementById('addProductBtn') && !!document.getElementById('productsAddBtn').offsetParent,
  };
`);
check('Products: the counter first (no heading of its own), then Hidden with its count', list.counter.join() === 'Gacha,Pin' && list.hidden.join() === 'Old badge' && list.heads.join() === 'Hidden · 1', list);
check('a row shows price (no profit per item, no payment methods)', /Rp\s5\.000/.test(list.pinText) && !/profit|E-wallet/.test(list.pinText), list.pinText);
check('no delete buttons on rows; Add product is the + in the page header (no second one at the end)', list.deleteButtons === 0 && list.addButton, list);

// 3. Saving a hidden product moves a product between sections; tapping a row opens the editor
const moves = await run(page, `${H}
  document.querySelector('.product-edit-btn[data-name="Old badge"]').click(); document.getElementById('saveProductBtn').click();
  await wait();
  const afterOn = { counter: rows('counter'), hidden: rows('hidden'), sell: stored('cntrProducts').map((p) => p.name) };
  document.querySelector('.product-edit-btn[data-name="Pin"]').click();
  const editor = { screen: document.querySelector('.screen.active').id, name: document.getElementById('editName').value };
  return { afterOn, editor };
`);
check('saving a hidden product moves it onto the counter', moves.afterOn.hidden.length === 0 && moves.afterOn.sell.includes('Old badge'), moves.afterOn);
check('tapping a row opens that product in the editor', moves.editor.screen === 'productEditScreen' && moves.editor.name === 'Pin', moves.editor);

// 4. Delete lives in the editor: asks first, then removes the product everywhere
const del = await run(page, `${H}
  document.getElementById('removeProductBtn').click();
  const asked = document.getElementById('confirmModalOverlay').classList.contains('open') && /^Delete 'Pin'?/.test(document.getElementById('confirmModalMessage').textContent);
  document.getElementById('confirmModalConfirmBtn').click();
  await wait();
  return { asked, screen: document.querySelector('.screen.active').id, active: stored('cntrProducts').map((p) => p.name), history: stored('cntrProductHistory').map((p) => p.name) };
`);
check('editor delete asks first, then removes the product from the counter and the list', del.asked && del.screen === 'productHistoryScreen' && !del.active.includes('Pin') && !del.history.includes('Pin'), del);

// 5. A hidden product can be deleted from its editor too
await page.evaluate(() => { localStorage.cntrProducts = JSON.stringify(JSON.parse(localStorage.cntrProducts).filter((p) => p.name !== 'Old badge')); });
await page.reload();
await page.waitForTimeout(500);
const delHidden = await run(page, `${H}
  document.querySelector('.tabbar .tab[data-tab="productHistoryScreen"]').click();
  await wait();
  document.querySelector('.product-edit-btn[data-name="Old badge"]').click();
  const visible = getComputedStyle(document.getElementById('removeProductBtn')).display !== 'none';
  document.getElementById('removeProductBtn').click();
  document.getElementById('confirmModalConfirmBtn').click();
  await wait();
  return { visible, history: stored('cntrProductHistory').map((p) => p.name) };
`);
check('a hidden product can be deleted from its editor', delHidden.visible && !delHidden.history.includes('Old badge'), delHidden);

// 6. Deleting a product keeps all its sales, from earlier days and today
await run(page, `
  const day = 86400000, now = Date.now();
  const sale = (product, price, at) => ({ product, price, cost: 1000, payment: 'Cash', timestamp: new Date(at).toISOString() });
  localStorage.clear();
  localStorage.setItem('cntrMeta.tutorialOffered', 'test');
  localStorage.cntrProducts = localStorage.cntrProductHistory = JSON.stringify([
    { name: 'Gacha', price: 25000, cost: 12000, color: '#f76495' },
    { name: 'Pin', price: 5000, cost: 1000, color: '#31b500' },
  ]);
  localStorage.cntrLiveEvent = JSON.stringify({ id: 'live', name: null, startedAt: new Date(now - 2 * day).toISOString(), dayBreaks: [new Date(now - day).toISOString()] });
  localStorage.cntrSales = JSON.stringify([sale('Pin', 5000, now - 1.5 * day), sale('Pin', 5000, now - 1.4 * day), sale('Pin', 5000, now - 60000), sale('Gacha', 25000, now - 30000)]);
`);
await load();
const deleted = await run(page, `${H}
  document.querySelector('.tile[data-product="Pin"] .tile-edit').click();
  document.getElementById('removeProductBtn').click();
  const message = document.getElementById('confirmModalMessage').textContent;
  document.getElementById('confirmModalConfirmBtn').click();
  await wait(200);
  tab('eventScreen');
  const pinRow = [...document.querySelectorAll('#eventCard .swatch')].map((s) => s.parentElement).find((row) => /Pin/.test(row.textContent));
  const swatch = pinRow ? getComputedStyle(pinRow.querySelector('.swatch')).backgroundColor : 'no row';
  return { message, pinSales: stored('cntrSales').filter((s) => s.product === 'Pin').length, onCounter: stored('cntrProducts').map((p) => p.name), swatch };
`);
check('deleting a product asks with "Its sales stay in your reports"', /Its sales stay in your reports/.test(deleted.message), deleted.message);
check('deleting a product keeps all 3 of its sales (2 earlier days, 1 today) and takes it off the counter', deleted.pinSales === 3 && !deleted.onCounter.includes('Pin'), deleted);
check('a deleted product still shows on the Event screen with a visible colour', !/no row|rgba\(0, 0, 0, 0\)|transparent/.test(deleted.swatch), deleted.swatch);
const recreated = await run(page, `${H}
  tab('salesScreen');
  document.getElementById('openProductEdit').click();
  const set = (id, value) => { const input = document.getElementById(id); input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); };
  set('editName', 'Pin'); set('editPrice', '9000');
  document.getElementById('saveProductBtn').click();
  await wait(200);
  return stored('cntrSales').filter((s) => s.product === 'Pin').map((s) => s.price);
`);
check('re-creating a product with the same name keeps the old sales at their old price', recreated.join() === '5000,5000,5000', recreated);

check('no uncaught exceptions', errors.length === 0, errors.join(' | '));
await browser.close();
done();

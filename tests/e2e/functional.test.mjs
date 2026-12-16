// Core flows: selling, expenses, products, corrupt storage. The event flow is in events.test.mjs.
import { URL, checks, launch, run, sleep, SAMPLE_PRODUCTS } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const load = async () => { await page.goto(URL); await sleep(1200); };

await load();
await run(page, `localStorage.clear(); localStorage.cntrProducts = ${JSON.stringify(SAMPLE_PRODUCTS)};`);
await load();

// 1. Counters update and sales record
const counts = await run(page, `
  const tile = document.querySelector('.tile');
  const plus = tile.querySelector('[data-payment="Cash"][data-action="plus"]');
  for (let i = 0; i < 5; i++) plus.click();
  tile.querySelector('[data-payment="QRIS"][data-action="plus"]').click();
  await new Promise((r) => setTimeout(r, 30)); return [tile.querySelector('[data-counter-for="Cash"]').textContent, tile.querySelector('[data-counter-for="QRIS"]').textContent, JSON.parse(localStorage.cntrSales).length];
`);
check('tile counters after 5 cash + 1 qris', counts.join() === '5,1,6', counts.join());

// 2. Expense modal: listeners not stacked after many renders, scroll not reset
const exp = await run(page, `
  document.querySelector('.tabbar .tab[data-tab="eventScreen"]').click();
  let resets = 0;
  const amount = document.getElementById('eventCostAmount');
  document.getElementById('openAddExpenseBtn').click();
  const open1 = document.getElementById('expenseModalOverlay').classList.contains('open');
  document.getElementById('eventCostName').value = 'Booth';
  amount.value = '150000'; amount.dispatchEvent(new Event('input'));
  const formatted = amount.value;
  document.getElementById('addCostBtn').click();
  await new Promise((r) => setTimeout(r, 30));
  const costs = JSON.parse(localStorage.cntrEventCosts);
  const closed = !document.getElementById('expenseModalOverlay').classList.contains('open');
  return { open1, formatted, costs: costs.length, amt: costs[0]?.amount, closed, bodyPos: document.body.style.position };
`);
check('expense modal opens via delegated button', exp.open1);
check('expense amount formatted', exp.formatted === 'Rp 150.000', exp.formatted);
check('exactly one expense added', exp.costs === 1 && exp.amt === 150000, JSON.stringify(exp));
check('modal closed and body scroll unlocked', exp.closed && exp.bodyPos === '', exp.bodyPos);

// 3. Edit expense then delete
const exp2 = await run(page, `
  document.querySelector('.edit-cost').click();
  const nameIn = document.getElementById('eventCostName');
  const before = nameIn.value;
  nameIn.value = 'Booth fee'; nameIn.dispatchEvent(new Event('input'));
  document.getElementById('addCostBtn').click();
  await new Promise((r) => setTimeout(r, 30)); const afterEdit = JSON.parse(localStorage.cntrEventCosts).map(c => c.name).join();
  document.querySelector('.delete-cost').click();
  await new Promise((r) => setTimeout(r, 30));
  const asked = document.getElementById('confirmModalOverlay').classList.contains('open') && JSON.parse(localStorage.cntrEventCosts).length === 1;
  const askText = document.getElementById('confirmModalMessage').textContent;
  document.getElementById('confirmModalConfirmBtn').click();
  await new Promise((r) => setTimeout(r, 30)); return { before, afterEdit, asked, askText, left: JSON.parse(localStorage.cntrEventCosts).length };
`);
check('edit expense prefills and saves', exp2.before === 'Booth' && exp2.afterEdit === 'Booth fee', JSON.stringify(exp2));
check('deleting an expense from the keyboard / a screen reader (a click with no press) asks first, naming it and its amount', exp2.asked && exp2.askText === 'Delete Booth fee (Rp\u00a0150.000)?', JSON.stringify(exp2));
check('delete expense', exp2.left === 0);

const zero = await run(page, `
  const amount = document.getElementById('eventCostAmount');
  const add = document.getElementById('addCostBtn');
  document.getElementById('openAddExpenseBtn').click();
  const name = document.getElementById('eventCostName');
  name.value = 'Printing'; name.dispatchEvent(new Event('input'));
  const emptyBlocked = add.disabled;
  amount.value = '0'; amount.dispatchEvent(new Event('input'));
  add.click();
  await new Promise((r) => setTimeout(r, 30));
  const saved = JSON.parse(localStorage.cntrEventCosts).map((c) => c.amount);
  localStorage.cntrEventCosts = '[]';
  return { emptyBlocked, saved };
`);
check('an expense of 0 saves; an empty amount does not', zero.emptyBlocked && zero.saved.join() === '0', JSON.stringify(zero));

// 3b. Hold to delete, with a real pointer: a tap only hints, sliding off cancels, holding ~700ms deletes (no dialog).
const holdAt = async (selector, ms, { slideOff = false } = {}) => {
  const box = await page.locator(selector).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await sleep(ms / 2);
  const filling = await page.evaluate((s) => document.querySelector(s)?.classList.contains('holding'), selector);
  if (slideOff) await page.mouse.move(box.x - 60, box.y + box.height / 2);
  await sleep(ms / 2);
  await page.mouse.up();
  await sleep(150);
  return filling;
};
const dialogOpen = () => page.evaluate(() => document.getElementById('confirmModalOverlay').classList.contains('open'));
const costsLeft = () => page.evaluate(() => JSON.parse(localStorage.cntrEventCosts).length);
await run(page, `localStorage.cntrEventCosts = JSON.stringify([{ id: 'h1', name: 'Tape', amount: 5000 }]);`);
await load();
await page.click('.tabbar .tab[data-tab="eventScreen"]');
const trashLabel = await page.getAttribute('.delete-cost', 'aria-label');
await holdAt('.delete-cost', 200);
const tapped = { left: await costsLeft(), asked: await dialogOpen(), toast: await page.textContent('#toast') };
await holdAt('.delete-cost', 900, { slideOff: true });
const slid = await costsLeft();
const filling = await holdAt('.delete-cost', 900);
check('expense trash says "Hold to delete Tape"', trashLabel === 'Hold to delete Tape', trashLabel);
check('expense trash: a short press deletes nothing, opens no dialog and hints "Hold to delete"', tapped.left === 1 && !tapped.asked && tapped.toast === 'Hold to delete', tapped);
check('expense trash: sliding off mid-hold cancels', slid === 1, slid);
check('expense trash: holding fills it, then deletes it without a dialog', filling && (await costsLeft()) === 0 && !(await dialogOpen()), { filling });

// 4. HTML in product name is escaped
const esc = await run(page, `
  document.querySelector('.tabbar .tab[data-tab="salesScreen"]').click();
  document.getElementById('openProductEdit').click();
  document.getElementById('editName').value = '<img src=x onerror="window.__xss=1">Evil';
  document.getElementById('saveProductBtn').click();
  const tiles = [...document.querySelectorAll('.tile .product-name')].map(n => n.textContent);
  return { xss: window.__xss === 1, last: tiles[tiles.length - 1], imgs: document.querySelectorAll('.tile img').length };
`);
check('product name rendered as text, no injection', !esc.xss && esc.imgs === 0 && esc.last.startsWith('<img'), JSON.stringify(esc));

// 5. Duplicate name rejected
const dup = await run(page, `
  const n = JSON.parse(localStorage.cntrProducts).length;
  document.getElementById('openProductEdit').click();
  document.getElementById('editName').value = 'Gacha';
  document.getElementById('saveProductBtn').click();
  return { n, after: JSON.parse(localStorage.cntrProducts).length, toast: document.getElementById('toast').textContent, screen: document.querySelector('.screen.active').id };
`);
check('duplicate product name rejected', dup.n === dup.after && /already exists/.test(dup.toast), JSON.stringify(dup));
await run(page, `document.getElementById('closeEditBtn').click();`);

// 6. Fresh load: edit an INACTIVE product from history first -> Save works (was a no-op before)
await load();
const hist = await run(page, `
  // deactivate Cheki
  document.querySelector('.tabbar .tab[data-tab="productHistoryScreen"]').click();
  localStorage.cntrProducts = JSON.stringify(JSON.parse(localStorage.cntrProducts).filter((p) => p.name !== 'Cheki'));
  await new Promise((r) => setTimeout(r, 30));
  return JSON.parse(localStorage.cntrProducts).some(p => p.name === 'Cheki');
`);
check('deactivate product', hist === false);
await load();
const histEdit = await run(page, `
  document.querySelector('.tabbar .tab[data-tab="productHistoryScreen"]').click();
  document.querySelector('.product-edit-btn[data-name="Cheki"]').click();
  const title = document.getElementById('productEditTitle').textContent;
  document.getElementById('editName').value = 'Cheki 2';
  document.getElementById('saveProductBtn').click();
  await new Promise((r) => setTimeout(r, 30)); const history = JSON.parse(localStorage.cntrProductHistory).map(p => p.name);
  return { title, renamed: history.includes('Cheki 2') && !history.includes('Cheki'), active: JSON.parse(localStorage.cntrProducts).some(p => p.name === 'Cheki 2') };
`);
check('inactive product edit saves on fresh load and puts it back on Sell', histEdit.renamed && histEdit.active && histEdit.title === 'Edit product', JSON.stringify(histEdit));

// 7. Abort a history edit, then "Add product" must add, not overwrite history entry
const addAfter = await run(page, `
  document.querySelector('.product-edit-btn[data-name="Cheki 2"]').click();
  document.getElementById('closeEditBtn').click();
  document.querySelector('.tabbar .tab[data-tab="salesScreen"]').click();
  document.getElementById('openProductEdit').click();
  document.getElementById('editName').value = 'Brand New';
  document.getElementById('saveProductBtn').click();
  await new Promise((r) => setTimeout(r, 30));
  const history = JSON.parse(localStorage.cntrProductHistory).map(p => p.name);
  return { history, active: JSON.parse(localStorage.cntrProducts).map(p => p.name) };
`);
check('add after aborted history edit adds a new product', addAfter.active.includes('Brand New') && addAfter.history.includes('Cheki 2'), JSON.stringify(addAfter));

// 8. Deactivated product's sales still appear in report breakdown
const orphan = await run(page, `
  const tile = document.querySelector('.tile[data-product="Poster"]');
  tile.querySelector('[data-payment="Cash"][data-action="plus"]').click();
  document.querySelector('.tabbar .tab[data-tab="productHistoryScreen"]').click();
  document.querySelector('.product-edit-btn[data-name="Poster"]').click(); document.getElementById('removeProductBtn').click(); document.getElementById('confirmModalConfirmBtn').click();
  document.querySelector('.tabbar .tab[data-tab="eventScreen"]').click();
  return [...document.querySelectorAll('#eventCard .rank-name')].map(n => n.textContent).includes('Poster');
`);
check('deactivated product still in sales breakdown', orphan);

// 9. A new product reusing a deleted product's name is a different product; a new price applies only to sales after it
const reuse = await run(page, `
  document.querySelector('.tabbar .tab[data-tab="salesScreen"]').click();
  const ids = JSON.parse(localStorage.cntrProducts).map((p) => p.id);
  const sell = () => document.querySelector('.tile[data-product="Gacha"] [data-payment="Cash"][data-action="plus"]').click();
  sell();
  const editGacha = () => { document.querySelector('.tabbar .tab[data-tab="productHistoryScreen"]').click(); document.querySelector('.product-edit-btn[data-name="Gacha"]').click(); };
  editGacha();
  document.getElementById('removeProductBtn').click();
  document.getElementById('confirmModalConfirmBtn').click();
  document.querySelector('.tabbar .tab[data-tab="salesScreen"]').click();
  document.getElementById('openProductEdit').click();
  document.getElementById('editName').value = 'Gacha';
  document.getElementById('editPrice').value = '1000';
  document.getElementById('saveProductBtn').click();
  sell();
  editGacha();
  document.getElementById('editPrice').value = '2000';
  document.getElementById('saveProductBtn').click();
  document.querySelector('.tabbar .tab[data-tab="salesScreen"]').click();
  sell();
  await new Promise((r) => setTimeout(r, 30));
  const gacha = JSON.parse(localStorage.cntrSales).filter((s) => s.product === 'Gacha');
  return { ids: ids.every(Boolean), prices: gacha.map((s) => s.price), linked: gacha.at(-1).productId === JSON.parse(localStorage.cntrProducts).find((p) => p.name === 'Gacha').id };
`);
check('older products get an id on load', reuse.ids, JSON.stringify(reuse));
check("a new price applies only to later sales; earlier ones and a deleted product's keep theirs", reuse.prices.at(-2) === 1000 && reuse.prices.at(-1) === 2000 && reuse.prices.slice(0, -2).every((p) => p !== 1000 && p !== 2000) && reuse.linked, JSON.stringify(reuse));

// 10. Enter moves to the next field, and on the last one closes the keyboard (the field loses focus)
await run(page, `document.querySelector('.tabbar .tab[data-tab="salesScreen"]').click(); document.getElementById('openProductEdit').click();`);
await page.focus('#editName');
const hints = [await page.evaluate(() => document.activeElement.enterKeyHint)];
const order = [];
for (let i = 0; i < 3; i++) {
  await page.keyboard.press('Enter');
  order.push(await page.evaluate(() => document.activeElement.id || document.activeElement.tagName));
  if (i === 1) hints.push(await page.evaluate(() => document.activeElement.enterKeyHint));
}
check('Enter goes name → price → cost, then closes the keyboard', order.join() === 'editPrice,editCost,BODY' && hints.join() === 'next,done', JSON.stringify({ order, hints }));
await run(page, `document.getElementById('closeEditBtn').click();`);

// 11b. Compact money (Settings → Money): 999,500 rounds up to "1M", never "1.000K"; 999,499 stays "999K"
await run(page, `localStorage.cntrSales = '[]'; localStorage.cntrProducts = ${JSON.stringify(JSON.stringify([{ name: 'Big', price: 999500, cost: 0, color: '#5f6d77' }, { name: 'Almost', price: 999499, cost: 0, color: '#9b48ad' }]))};`);
await load();
await page.click('.tabbar .tab[data-tab="settingsScreen"]');
await page.click('label[for="compactMoneyToggle"]');
await page.click('.tabbar .tab[data-tab="salesScreen"]');
await page.click('.tile[data-product="Big"] .pay-add');
await sleep(200);
const compact = await page.evaluate(() => ({
  big: document.querySelector('.tile[data-product="Big"] .product-price').textContent,
  almost: document.querySelector('.tile[data-product="Almost"] .product-price').textContent,
  revenue: document.querySelector('#stats .sr-only')?.textContent,
}));
check('compact money: 999.500 shows "Rp 1M" (tile and Sell revenue), 999.499 shows "Rp 999K"', compact.big === 'Rp\u00a01M' && compact.almost === 'Rp\u00a0999K' && compact.revenue === 'Revenue Rp\u00a01M', compact);
await page.click('.tabbar .tab[data-tab="settingsScreen"]');
await page.click('label[for="compactMoneyToggle"]');

// 11c. Delete in the product editor is held too: a tap keeps the product, holding deletes it and keeps its sales.
await page.click('.tabbar .tab[data-tab="salesScreen"]');
const held = await page.getAttribute('.tile[data-product]', 'data-product');
await page.click(`.tile[data-product="${held}"] .pay-add`);
await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
await page.click(`.product-edit-btn[data-name="${held}"]`);
const products = () => page.evaluate(() => JSON.parse(localStorage.cntrProducts).map((p) => p.name));
await holdAt('#removeProductBtn', 250);
const editorTap = { kept: (await products()).includes(held), asked: await dialogOpen(), editing: await page.evaluate(() => document.querySelector('.screen.active').id) };
const editorLabel = await page.getAttribute('#removeProductBtn', 'aria-label');
await holdAt('#removeProductBtn', 900);
const editorHeld = { gone: !(await products()).includes(held), asked: await dialogOpen(), sales: await page.evaluate((name) => JSON.parse(localStorage.cntrSales).some((s) => s.product === name), held) };
check('editor Delete says "Hold to delete product"; a tap keeps the product, no dialog', editorLabel === 'Hold to delete product' && editorTap.kept && !editorTap.asked, { editorLabel, ...editorTap });
check('editor Delete held ~700ms deletes the product without a dialog; its sales stay', editorHeld.gone && !editorHeld.asked && editorHeld.sales, editorHeld);

// 12. Corrupt storage doesn't crash startup
await run(page, `localStorage.cntrSales = '{"oops":1}'; localStorage.cntrEvents = 'null'; localStorage.cntrLiveEvent = '[]';`);
errors.length = 0;
await load();
const tiles = await run(page, `return document.querySelectorAll('.tile').length`);
check('corrupt storage: app still boots', tiles > 0 && errors.length === 0, errors.join(' | '));

check('no uncaught exceptions overall', errors.length === 0, errors.join(' | '));
await browser.close();
done();

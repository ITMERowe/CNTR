// Stock by category: the product editor, Stock and Simple tiles side by side on Sell, restock, undo, import, the update notice.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];

// The product editor by category: chips of the categories, Price only for per-product pricing, Stock only for Stock categories.
const CATEGORIES = [
  { name: 'Poster', counting: 'stock', pricing: 'product' },
  { name: 'Keychain', counting: 'stock', pricing: 'product' },
  { name: 'General', counting: 'simple', pricing: 'product' },
  { name: 'Sticker', counting: 'simple', pricing: 'category', price: 15000 },
];
for (const [width, height] of [[320, 700], [412, 892], [1024, 700]]) {
  const at = `${width}px editor:`;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate((categories) => {
    localStorage.clear();
    localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' });
    localStorage.cntrCategories = JSON.stringify(categories);
  }, CATEGORIES);
  await page.reload();
  await sleep(900);

  const products = () => page.evaluate(() => JSON.parse(localStorage.getItem('cntrProducts') ?? '[]'));
  const find = async (name) => (await products()).find((p) => p.name === name);
  const save = async () => { await page.click('#saveProductBtn'); await sleep(300); };
  const add = async () => { await page.click('.tabbar .tab[data-tab="salesScreen"]'); await page.click('#openProductEdit'); await sleep(200); };
  const pick = async (name) => { await page.click(`#typeOptions .type-chip[data-value="${name}"]`); await sleep(100); };
  const picked = () => page.evaluate(() => document.querySelector('#typeOptions [aria-pressed="true"]')?.dataset.value);
  const shown = (selector) => page.isVisible(selector);
  const leave = async () => { await page.click('#closeEditBtn'); await sleep(200); if (await page.evaluate(() => document.querySelector('#confirmModalOverlay').classList.contains('open'))) await page.click('#confirmModalConfirmBtn'); await sleep(200); };
  const overflow = () => page.evaluate(() => [...document.querySelectorAll('.screen.active *')].filter((node) => !node.closest('.type-chips:not(.type-chips-wrap), .color-picker') && node.getBoundingClientRect().right > window.innerWidth + 1).length);

  await add();
  const chips = await page.locator('#typeOptions .type-chip').allTextContents();
  check(`${at} the picker is the categories, nothing to type`, chips.join() === 'Poster,Keychain,General,Sticker' && !(await page.locator('#editType').count()), chips);
  check(`${at} Sell's category chip is picked first`, (await picked()) === 'Poster');
  await pick('Poster');
  check(`${at} a Stock category shows Price and Stock`, (await shown('#editPrice')) && (await shown('#editStock')));
  await pick('Sticker');
  check(`${at} a one-price category hides Price; Simple hides Stock`, !(await shown('#editPrice')) && !(await shown('#editStock')));
  await pick('General');
  check(`${at} per-product Simple shows Price, no Stock`, (await shown('#editPrice')) && !(await shown('#editStock')));
  check(`${at} picking writes nothing`, (await products()).length === 0);
  await page.fill('#editName', 'Mug');
  await page.fill('#editPrice', '40000');
  await save();
  const mug = await find('Mug');
  check(`${at} General: no type, no prefix, no stock`, mug && !('type' in mug) && !('stock' in mug) && mug.price === 40000, mug);

  // Stock category, group with stock per variant.
  await add();
  await pick('Poster');
  await page.click('label[for="editGroupToggle"]');
  await page.fill('#editGroup', 'Miku');
  const row = page.locator('#editVariants .variant-row').first();
  for (const [i, value] of ['A4', '35000', '7000', '1'].entries()) await row.locator('input').nth(i).fill(value);
  check(`${at} editor fits`, (await overflow()) === 0);
  await row.locator('input').nth(1).fill('1500000');
  const price = await row.locator('input').nth(1).evaluate((i) => [i.scrollWidth, i.clientWidth, i.value]);
  check(`${at} a 7-digit price is not cut`, price[0] <= price[1] + 1, price);
  await row.locator('input').nth(1).fill('35000');
  await save();
  const a4 = await find('Poster Miku A4');
  check(`${at} saved in its Stock category, prefixed, with stock`, a4?.type === 'Poster' && a4.stock === 1 && a4.price === 35000, await products());

  // A new product starts empty: nothing is copied from the last group.
  await add();
  await pick('Poster');
  const copied = await page.evaluate(() => [...document.querySelectorAll('#editVariants .variant-row input')].map((i) => i.value).join('|'));
  check(`${at} a new character starts with no variants and Group off`, copied === '' && !(await page.isChecked('#editGroupToggle')), copied);
  await leave();

  // One price: no Price field, saved at the category's price; Simple: no stock.
  await add();
  await pick('Sticker');
  await page.fill('#editName', 'Cat');
  await save();
  const cat = await find('Sticker Cat');
  check(`${at} one-price product saved at the category price, prefixed, no stock`, cat?.type === 'Sticker' && cat.price === 15000 && !('stock' in cat), cat);
  await add();
  await pick('Sticker');
  if (!(await page.isChecked('#editGroupToggle'))) await page.click('label[for="editGroupToggle"]');
  await page.fill('#editGroup', 'Holo');
  const holo = page.locator('#editVariants .variant-row').first();
  const cells = await holo.locator('input').evaluateAll((inputs) => inputs.map((input) => !input.hidden));
  check(`${at} one-price variant rows hide Price and Stock`, cells.join() === 'true,false,true,false,false' && !(await shown('#editVariants .variant-num:nth-child(1)')) && !(await shown('#editVariants .variant-num:nth-child(3)')), cells);
  await holo.locator('input').nth(0).fill('A6');
  await holo.locator('input').nth(2).fill('2000');
  check(`${at} one-price rows fit`, (await overflow()) === 0);
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/editor-oneprice-${width}.png` });
  await save();
  const a6 = await find('Sticker Holo A6');
  check(`${at} one-price variant saved at the category price`, a6?.price === 15000 && a6.cost === 2000 && a6.type === 'Sticker' && !('stock' in a6), a6);

  // Stock category, single product: Stock is required as before (empty is 0, sold out).
  await add();
  await pick('Keychain');
  if (await page.isChecked('#editGroupToggle')) await page.click('label[for="editGroupToggle"]');
  await page.fill('#editName', 'Miku');
  await page.fill('#editPrice', '45000');
  await page.fill('#editStock', '3');
  await save();
  check(`${at} Stock single saved prefixed with its stock`, (await find('Keychain Miku'))?.stock === 3);

  // Moving a product to a Simple category keeps its stock number (not counted there).
  await page.evaluate(() => document.querySelector('.tabbar .tab[data-tab="productHistoryScreen"]').click());
  await sleep(300);
  await page.click('.product-edit-btn[data-name="Keychain Miku"]');
  await sleep(300);
  check(`${at} editing picks the product's category`, (await picked()) === 'Keychain');
  await pick('General');
  await save();
  const movedMiku = await find('Miku');
  check(`${at} moved to General: bare name, no type, stock number kept`, movedMiku && !('type' in movedMiku) && movedMiku.stock === 3, movedMiku);
  await page.close();
}

// A fresh install: General exists, is picked, and a product saves at once (nothing stored yet).
{
  const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate(() => { localStorage.clear(); localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' }); });
  await page.reload();
  await sleep(900);
  await page.click('#openProductEdit');
  await sleep(200);
  const chips = await page.locator('#typeOptions .type-chip[aria-pressed="true"]').allTextContents();
  check('fresh install: General is there and picked', chips.join() === 'General', chips);
  await page.fill('#editName', 'Mug');
  await page.fill('#editPrice', '40000');
  await page.click('#saveProductBtn');
  await sleep(300);
  const mug = await page.evaluate(() => JSON.parse(localStorage.getItem('cntrProducts') ?? '[]')[0]);
  check('fresh install: the first product saves in General', mug?.name === 'Mug' && !('type' in mug), mug);
  await page.close();
}

// Sell by category: a Simple and a Stock category side by side; Settings has no Stock mode row; import adds categories.
const sellProduct = (id, name, extra) => ({ id, name, price: 35000, cost: 7000, color: '#ff4d4d', ...extra });
// Mug keeps a stock number from when General was Stock: Simple never shows or uses it.
const SELL = [sellProduct('m', 'Mug', { stock: 0 }), sellProduct('a', 'Poster Miku A4', { type: 'Poster', group: 'Miku', stock: 1 })];
for (const [width, height] of [[320, 700], [412, 892], [1024, 700]]) {
  const at = `${width}px:`;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate(([categories, products]) => {
    localStorage.clear();
    localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' });
    localStorage.cntrCategories = JSON.stringify(categories);
    localStorage.cntrProducts = localStorage.cntrProductHistory = JSON.stringify(products);
    localStorage['cntrMeta.tutorialDone'] = '1';
  }, [CATEGORIES, SELL]);
  await page.reload();
  await sleep(900);

  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);
  const tab = async (id) => { await page.click(`.tabbar .tab[data-tab="${id}"]`); await sleep(300); };
  const chip = async (name) => { await page.click(`#typeChips .type-chip >> text="${name}"`); await sleep(200); };
  const stock = async (name) => (await stored('cntrProducts')).find((p) => p.name === name)?.stock;
  const half = (name) => page.locator(`.pay-add[data-payment="Cash"][aria-label*="${name}"]`);
  // A group's half opens the variant sheet; the card sells.
  const card = page.locator('.variant-card[data-variant="Poster Miku A4"]');
  const openSheet = async () => { await page.locator('.tile-group .pay-add[data-payment="Cash"]').click(); await sleep(400); };
  const sellVariant = async () => { await openSheet(); await card.click(); await sleep(300); };
  const overflow = () => page.evaluate(() => [...document.querySelectorAll('.screen.active *')].filter((node) => !node.closest('.type-chips:not(.type-chips-wrap), .color-picker') && node.getBoundingClientRect().right > window.innerWidth + 1).length);

  const chips = await page.locator('#typeChips .type-chip').allTextContents();
  check(`${at} Sell chips are the categories, the first picked`, chips.join() === 'Poster,Keychain,General,Sticker' && (await page.locator('#typeChips [aria-pressed="true"]').textContent()) === 'Poster', chips);
  check(`${at} only the picked category's tiles`, (await page.locator('.tile').count()) === 1 && (await page.locator('.tile[data-group="Miku"]').count()) === 1);
  check(`${at} tile shows no stock label while there is stock`, (await page.locator('.tile-stock').count()) === 0);

  const heightBefore = (await page.locator('.tile').boundingBox()).height;
  await sellVariant();
  const heightAfter = (await page.locator('.tile').boundingBox()).height;
  check(`${at} selling out never grows the tile`, heightAfter <= heightBefore + 1, [heightBefore, heightAfter]);
  check(`${at} a sale lowers stock`, (await stock('Poster Miku A4')) === 0);
  const tileOut = await page.locator('.tile-stock').count();
  await openSheet();
  const out = { card: await card.getAttribute('class'), text: await card.textContent() };
  await card.click();
  await sleep(300);
  const blocked = { sales: (await stored('cntrSales')).length, restock: await page.isVisible('#restockOverlay'), stock: await stock('Poster Miku A4') };
  check(`${at} Stock at 0: sold out, sale blocked, restock offered`, tileOut === 1 && out.card.includes('is-out') && out.text.includes('Sold out') && blocked.sales === 1 && blocked.restock && blocked.stock === 0, { tileOut, out, blocked });
  await page.click('#restockCloseBtn');
  await sleep(300);
  check(`${at} sold out fits`, (await overflow()) === 0);
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/soldout-${width}.png` });
  await page.click('.pay-undo:not(:disabled)');
  await sleep(500);
  check(`${at} undo gives it back`, (await stock('Poster Miku A4')) === 1);

  await sellVariant();
  await openSheet();
  await card.click();
  await page.fill('#restockInput', '10');
  await page.click('#restockAddBtn');
  await sleep(300);
  check(`${at} restock adds the typed amount`, (await stock('Poster Miku A4')) === 10);

  // Side by side: the Simple category's tile ignores its kept stock number.
  await chip('General');
  check(`${at} Simple tile: no Sold out at stock 0`, (await page.locator('.tile[data-product="Mug"]').count()) === 1 && (await page.locator('.tile-stock, .pay.is-out').count()) === 0);
  check(`${at} Simple has no Bundle switch`, !(await page.isVisible('#bundleSwitches')));
  await half('Mug').click();
  await sleep(300);
  check(`${at} Simple sells and keeps the number`, (await stored('cntrSales')).length === 2 && (await stock('Mug')) === 0 && !(await page.isVisible('#restockOverlay')));
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/sell-categories-${width}.png` });

  await tab('productHistoryScreen');
  const sub = (name) => page.locator(`.product-edit-btn[data-name="${name}"] .product-item-sub`).textContent();
  check(`${at} Products: stock only for Stock categories`, (await sub('Poster Miku A4')).includes('10 left') && !/left|Sold out/.test(await sub('Mug')), [await sub('Poster Miku A4'), await sub('Mug')]);

  await tab('settingsScreen');
  check(`${at} Settings has no Stock mode row`, !(await page.locator('#stockModeToggle').count()) && !(await page.locator('#settingsScreen', { hasText: 'Stock mode' }).count()));

  // Import: an old backup's stock product brings its category; a name already here stays as it is.
  const backup = { app: 'CNTR', format: 1, data: {
    cntrProducts: [{ id: 'x', name: 'mug', price: 1, cost: 0, color: '#000000' }, { id: 'y', name: 'Pin', price: 5000, cost: 0, color: '#ff4d4d' }],
    cntrStockProducts: [{ id: 'z', name: 'Print Rin', type: 'Print', price: 9000, cost: 0, color: '#4f6eff', stock: 4 }],
  } };
  const chooser = page.waitForEvent('filechooser');
  await page.click('#importProductsBtn');
  await (await chooser).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await sleep(300);
  const message = await page.textContent('#confirmModalMessage');
  check(`${at} import message names the new category`, message.includes('2 products and 1 category'), message);
  await Promise.all([page.waitForEvent('load'), page.click('#confirmModalConfirmBtn')]);
  await sleep(900);
  const list = await stored('cntrProducts');
  check(`${at} import adds the new products and keeps mine`, list.map((p) => p.name).join() === 'Mug,Poster Miku A4,Pin,Print Rin' && list[0].price === 35000, list);
  check(`${at} imported stock product keeps its stock in a new Stock category`, (await stock('Print Rin')) === 4 && (await stored('cntrCategories')).some((c) => c.name === 'Print' && c.counting === 'stock'));
  check(`${at} import leaves sales alone`, (await stored('cntrSales')).length === 2);
  await page.close();
}

// The update renames a Simple product that clashes with a Stock one, and says so once.
{
  const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.cntrSettings = JSON.stringify({ stockMode: true, language: 'en', currency: 'IDR' });
    localStorage.cntrProducts = localStorage.cntrProductHistory = JSON.stringify([{ id: 's', name: 'Mug', price: 1000, cost: 0, color: '#000000' }]);
    localStorage.cntrStockProducts = localStorage.cntrStockProductHistory = JSON.stringify([{ id: 't', name: 'Mug', type: 'Mug', price: 2000, cost: 0, color: '#000000', stock: 3 }]);
    localStorage.cntrSales = JSON.stringify([{ product: 'Mug', productId: 's', price: 1000, cost: 0, payment: 'Cash', timestamp: new Date(Date.now() - 4 * 864e5).toISOString() }]);
    localStorage['cntrMeta.tutorialDone'] = '1';
  });
  await page.reload();
  await sleep(900);
  const open = () => page.evaluate(() => document.querySelector('#confirmModalOverlay').classList.contains('open'));
  const text = await page.textContent('#confirmModalMessage');
  check('update: the renamed products are named', (await open()) && (await page.textContent('#confirmModalTitle')) === 'Products renamed' && text.startsWith('Some products') && text.includes('Mug 2'), text);
  check('update: the notice is stored with the update', (await page.evaluate(() => localStorage['cntrMeta.renamedNotice'] ?? '')).includes('Mug 2'));
  // Killed before closing it: it shows again.
  await page.reload();
  await sleep(900);
  check('update: an unclosed notice shows again', (await open()) && (await page.textContent('#confirmModalTitle')) === 'Products renamed');
  await page.click('#confirmModalConfirmBtn');
  await sleep(400);
  check('update: closing it goes on to the old-event check', (await open()) && (await page.textContent('#confirmModalConfirmBtn')) !== 'Close' && !(await page.evaluate(() => 'cntrMeta.renamedNotice' in localStorage)));
  await page.click('#confirmModalCancelBtn');
  await page.reload();
  await sleep(900);
  check('update: the notice does not come back', (await page.textContent('#confirmModalTitle')) !== 'Products renamed');
  await page.close();
}

check('no page errors', !errors.length, errors);
await browser.close();
done();

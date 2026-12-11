// Categories: the list in Products and the Category screen (counting, pricing, bundle, rename, delete), on data from Stock mode.
import { URL, checks, launch, sleep, unfold } from './lib.mjs';

const { check, done } = checks();
const browser = await launch({ folds: true });
const errors = [];
const product = (id, name, type, price, stock) => ({ id, name, ...(type && { type }), price, cost: 7000, color: '#ff4d4d', ...(stock !== undefined && { stock }) });
const SIMPLE = [product('s', 'Sticker', undefined, 5000)];
const STOCK = [product('a', 'Poster Miku', 'Poster', 30000, 2), product('b', 'Poster Rin', 'Poster', 30000, 5), product('c', 'Badge Miku', 'Badge', 20000, 3), product('d', 'Badge Rin', 'Badge', 20000, 1)];
const now = new Date().toISOString();
const SALES = [{ product: 'Poster Miku', productId: 'a', price: 30000, cost: 7000, payment: 'Cash', timestamp: now }];
const EVENTS = [{ id: 'e1', name: 'Old con', startedAt: '2026-10-01T03:00:00Z', endedAt: '2026-10-01T09:00:00Z', dayBreaks: [], products: [STOCK[0]], sales: [{ ...SALES[0], timestamp: '2026-10-01T04:00:00Z' }], expenses: [] }];

for (const [width, height] of [[320, 700], [412, 892], [1024, 700]]) {
  const at = `${width}px:`;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate((data) => {
    localStorage.clear();
    for (const [key, value] of Object.entries(data)) localStorage[key] = JSON.stringify(value);
    localStorage['cntrMeta.tutorialDone'] = '1';
  }, {
    cntrSettings: { stockMode: true, language: 'en', currency: 'IDR' },
    cntrProducts: SIMPLE,
    cntrProductHistory: SIMPLE,
    cntrStockProducts: STOCK,
    cntrStockProductHistory: STOCK,
    cntrSales: SALES,
    cntrEvents: EVENTS,
  });
  await page.reload();
  await sleep(900);
  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage[k] || '[]'), key);
  const category = async (name) => (await stored('cntrCategories')).find((item) => item.name === name);
  const typed = async (type) => (await stored('cntrProductHistory')).filter((item) => item.type === type);
  const tab = async (name) => { await page.click(`.tabbar .tab[data-tab="${name}"]`); await sleep(300); if (name === 'productHistoryScreen') await unfold(page); };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const screen = () => page.evaluate(() => document.querySelector('.screen.active')?.id);
  const open = async (name) => { await page.locator(`#productHistoryList .product-section[data-category="${name}"] .category-edit`).click(); await sleep(300); };
  const chip = (group, value) => page.click(`#${group} [data-value="${value}"]`);
  const save = async () => { await page.click('#saveCategoryBtn'); await sleep(300); };
  const confirmOpen = () => page.evaluate(() => document.querySelector('#confirmModalOverlay').classList.contains('open'));
  const shot = async (name) => process.env.CNTR_SHOTS && page.screenshot({ path: `${process.env.CNTR_SHOTS}/category-${name}-${width}.png` });

  await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
  await sleep(300);
  check(`${at} categories start folded`, (await page.locator('.category-fold').count()) > 0 && (await page.locator('.category-fold[open]').count()) === 0);
  await tab('productHistoryScreen');
  const rows = await page.locator('#productHistoryList .category-name').allTextContents();
  check(`${at} Products lists General and Poster`, rows.includes('General') && rows.includes('Poster'), rows);
  check(`${at} a row says counting and products`, (await page.locator('#productHistoryList .category-head', { hasText: 'Poster' }).textContent()).includes('2 on Sell'));
  check(`${at} Products fits`, (await overflow()) === 0);
  await shot('list');

  // Expense "For products": one folded box per category; it ticks everything inside and follows it.
  await tab('eventScreen');
  await page.click('#openAddExpenseBtn');
  await sleep(300);
  await page.click('label[for="expenseProductsToggle"]');
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('#expenseProducts > .check-group')].map((g) => ({ name: g.querySelector('strong').textContent, all: g.querySelector('.check-all').checked, ticked: g.querySelectorAll('.check-variants input:checked').length, open: !g.querySelector('.check-variants').hidden })));
  const folded = await boxes();
  const poster = page.locator('#expenseProducts > .check-group', { hasText: 'Poster' });
  await poster.locator('.check-group-head .check-row').click();
  const all = await boxes();
  await poster.locator('.check-fold').click();
  await poster.locator('.check-variants .check-row').first().click();
  const one = await boxes();
  const posterOf = (list) => list.find((g) => g.name === 'Poster');
  check(`${at} For products lists folded categories`, folded.length === 3 && folded.every((g) => !g.open && !g.all), folded);
  check(`${at} a category box ticks its products, and follows them`, posterOf(all).all && posterOf(all).ticked === 2 && !posterOf(one).all && posterOf(one).ticked === 1, { all, one });
  await shot('expense');
  await page.click('#expenseModalCloseBtn');
  await sleep(300);
  await tab('productHistoryScreen');

  // Add Keychain: Stock, one price.
  await page.click('#productsAddBtn');
  await page.click('#addCategoryBtn');
  await sleep(300);
  check(`${at} + opens the Category screen`, (await screen()) === 'categoryEditScreen');
  await page.fill('#categoryName', 'Keychain');
  const accent = () => page.evaluate(() => document.querySelector('#categoryEditScreen').style.getPropertyValue('--accent'));
  await page.click('#colorField');
  await page.fill('#editColorHexInput', '#b85dff');
  check(`${at} the screen takes the picked colour`, (await accent()).toLowerCase() === '#b85dff', await accent());
  await page.fill('#editColorHexInput', '#fd6e6e');
  check(`${at} the default colour leaves the app accent`, (await accent()) === '');
  await page.keyboard.press('Escape');
  check(`${at} chip rows can't scroll their pills out of view`, await page.evaluate(() => getComputedStyle(document.querySelector('#categoryCounting')).overflowY === 'visible'));
  await chip('categoryCounting', 'stock');
  await chip('categoryPricing', 'category');
  await page.fill('#categoryPrice', '15000');
  await page.fill('#categoryCost', '5000');
  check(`${at} Category screen fits`, (await overflow()) === 0);
  await shot('edit');
  await save();
  const keychain = await category('Keychain');
  check(`${at} Keychain stored`, keychain?.counting === 'stock' && keychain.pricing === 'category' && keychain.price === 15000 && keychain.cost === 5000, keychain);
  check(`${at} Save goes back to Products`, (await screen()) === 'productHistoryScreen');

  // A product added later in Keychain gets the one price, its stock and the prefix.
  await tab('salesScreen');
  await page.click('#openProductEdit');
  await sleep(200);
  await page.click('#typeOptions .type-chip[data-value="Keychain"]');
  check(`${at} the editor hides Price and Cost for Keychain`, !(await page.isVisible('#editPrice')) && !(await page.isVisible('#editCost')) && (await page.isVisible('#editStock')));
  if (await page.isChecked('#editGroupToggle')) await page.click('label[for="editGroupToggle"]');
  await page.fill('#editName', 'Len');
  await page.fill('#editStock', '2');
  await page.click('#saveProductBtn');
  await sleep(300);
  const len = (await stored('cntrProductHistory')).find((item) => item.name === 'Keychain Len');
  check(`${at} products added later get 15000`, len?.type === 'Keychain' && len.price === 15000 && len.cost === 5000 && len.stock === 2, len);
  // Opened and saved with nothing changed: id, price and stock stay.
  await tab('productHistoryScreen');
  await page.click('.product-edit-btn[data-name="Keychain Len"]');
  await sleep(300);
  await page.click('#saveProductBtn');
  await sleep(300);
  const again = (await stored('cntrProductHistory')).find((item) => item.name === 'Keychain Len');
  check(`${at} an unchanged save keeps id, price and stock`, again?.id === len?.id && again.price === 15000 && again.stock === 2, again);
  await tab('productHistoryScreen');

  // Names: required, unique without case.
  await page.click('#productsAddBtn');
  await page.click('#addCategoryBtn');
  await sleep(300);
  await save();
  check(`${at} an empty name is refused`, (await screen()) === 'categoryEditScreen' && (await page.getAttribute('#categoryName', 'aria-invalid')) === 'true');
  await page.fill('#categoryName', 'poster');
  await save();
  check(`${at} a taken name is refused`, (await screen()) === 'categoryEditScreen' && (await stored('cntrCategories')).length === 4);
  await page.click('#closeCategoryBtn');
  await sleep(200);
  check(`${at} Back with changes asks`, await confirmOpen());
  await page.click('#confirmModalConfirmBtn');
  await sleep(300);
  check(`${at} Discard goes back`, (await screen()) === 'productHistoryScreen');

  // Poster to one price: asks how many change; Cancel writes nothing.
  await open('Poster');
  await chip('categoryPricing', 'category');
  await page.fill('#categoryPrice', '35000');
  await page.fill('#categoryCost', '7000');
  await save();
  const message = await page.textContent('#confirmModalMessage');
  check(`${at} the confirm says how many change`, (await confirmOpen()) && message.includes('2 products'), message);
  await page.click('#confirmModalCancelBtn');
  await sleep(300);
  check(`${at} Cancel writes nothing`, (await typed('Poster')).every((item) => item.price === 30000) && (await category('Poster')).pricing === 'product');
  await save();
  await page.click('#confirmModalConfirmBtn');
  await sleep(300);
  const prices = async (type) => [...(await stored('cntrProducts')), ...(await stored('cntrProductHistory'))].filter((item) => item.type === type).map((item) => item.price);
  check(`${at} Confirm sets every Poster price`, (await prices('Poster')).join() === '35000,35000,35000,35000', await prices('Poster'));

  // Rename Poster to Print: products and live sales follow, the past event keeps Poster; Sell stays on it.
  await tab('salesScreen');
  await page.locator('#typeChips .type-chip', { hasText: 'Poster' }).click();
  await tab('productHistoryScreen');
  await open('Poster');
  await page.fill('#categoryName', 'Print');
  await save();
  await tab('salesScreen');
  check(`${at} Sell stays on the renamed category`, (await page.locator('#typeChips .type-chip[aria-pressed="true"]').textContent()) === 'Print');
  await tab('productHistoryScreen');
  const names = (await stored('cntrProductHistory')).map((item) => item.name);
  check(`${at} product names follow`, names.includes('Print Miku') && names.includes('Print Rin') && !names.some((name) => name.startsWith('Poster')), names);
  check(`${at} live sales follow`, (await stored('cntrSales'))[0].product === 'Print Miku');
  const past = (await stored('cntrEvents'))[0];
  check(`${at} the past event keeps Poster`, past.products[0].name === 'Poster Miku' && past.sales[0].product === 'Poster Miku');

  // Bundle: Stock only.
  await open('Print');
  check(`${at} bundle shown for Stock`, await page.isVisible('#categoryBundleField'));
  await page.click('label[for="categoryBundleOn"]');
  check(`${at} Bundle on starts one empty card`, (await page.locator('#categoryBundles .bundle-row').count()) === 1);
  await page.fill('#categoryBundles input >> nth=0', '3');
  await page.fill('#categoryBundles input >> nth=1', '100000');
  await page.click('label[for="categoryBundleOn"]');
  check(`${at} Bundle off hides the cards`, !(await page.isVisible('#categoryBundleBody')));
  await page.click('label[for="categoryBundleOn"]');
  check(`${at} Bundle back on keeps what was typed`, (await page.inputValue('#categoryBundles input >> nth=0')) === '3');
  await save();
  check(`${at} bundle stored`, JSON.stringify((await category('Print')).bundles) === '[{"size":3,"price":100000}]', await category('Print'));
  await open('General');
  check(`${at} bundle hidden for Simple`, !(await page.isVisible('#categoryBundleField')));
  check(`${at} General can be renamed but not deleted`, !(await page.isDisabled('#categoryName')) && !(await page.isVisible('#deleteCategoryBtn')));
  await page.click('#closeCategoryBtn');
  await sleep(300);

  // Delete with products: pick where they go; a name clash blocks that one.
  await open('Badge');
  await page.press('#deleteCategoryBtn', 'Enter');
  await sleep(300);
  check(`${at} delete asks where the products go`, await page.evaluate(() => document.querySelector('#moveCategoryOverlay').classList.contains('open')));
  const blocked = page.locator('#moveCategoryList .list-row', { hasText: 'Print' });
  check(`${at} a clash is shown and blocked`, (await blocked.isDisabled()) && (await blocked.textContent()).includes('Print Miku'), await blocked.textContent());
  check(`${at} move sheet fits`, (await overflow()) === 0);
  await shot('move');
  await page.locator('#moveCategoryList .list-row', { hasText: 'Keychain' }).click();
  await sleep(300);
  check(`${at} moving asks first`, await confirmOpen());
  await page.click('#confirmModalConfirmBtn');
  await sleep(300);
  const moved = (await typed('Keychain')).filter((item) => item.id === 'c' || item.id === 'd');
  check(`${at} products move and take the one price`, !(await category('Badge')) && moved.map((item) => `${item.name}:${item.price}:${item.stock}`).join() === 'Keychain Miku:15000:3,Keychain Rin:15000:1', moved);
  check(`${at} back on Products`, (await screen()) === 'productHistoryScreen');

  // Into General: no type, no prefix; prices, stock and ids stay.
  await open('Keychain');
  await page.press('#deleteCategoryBtn', 'Enter');
  await sleep(300);
  await page.locator('#moveCategoryList .list-row', { hasText: 'General' }).click();
  await sleep(300);
  await page.click('#confirmModalConfirmBtn');
  await sleep(300);
  const general = (await stored('cntrProductHistory')).filter((item) => item.id === 'c' || item.id === 'd');
  check(`${at} moved into General bare`, !(await category('Keychain')) && general.map((item) => `${item.name}:${'type' in item}:${item.price}:${item.stock}`).join() === 'Miku:false:15000:3,Rin:false:15000:1', general);
  check(`${at} sheets stay inside the app`, await page.evaluate(() => ['confirmModalOverlay', 'saveModalOverlay', 'expenseModalOverlay', 'compareModalOverlay', 'toast'].every((id) => document.getElementById(id).closest('.app'))));

  // Delete without products: a plain confirm.
  await page.click('#productsAddBtn');
  await page.click('#addCategoryBtn');
  await sleep(300);
  await page.fill('#categoryName', 'Spare');
  await save();
  await open('Spare');
  await page.press('#deleteCategoryBtn', 'Enter');
  await sleep(300);
  check(`${at} an empty category asks plainly`, await confirmOpen());
  await page.click('#confirmModalConfirmBtn');
  await sleep(300);
  check(`${at} empty category deleted`, !(await category('Spare')));
  await page.close();
}

// A fresh install has nothing stored: the screen still writes the categories.
const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(URL);
await page.evaluate(() => { localStorage.clear(); localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' }); localStorage['cntrMeta.tutorialDone'] = '1'; });
await page.reload();
await sleep(900);
await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
await sleep(300);
await page.click('#productsAddBtn');
  await page.click('#addCategoryBtn');
await sleep(300);
await page.fill('#categoryName', 'Poster');
await page.click('#saveCategoryBtn');
await sleep(300);
check('fresh install: category stored', await page.evaluate(() => JSON.parse(localStorage.cntrCategories || '[]').some((item) => item.name === 'Poster')));

// Every other category blocked (General, which always exists, already has a Miku): nowhere to move them.
await page.evaluate(([list, simple]) => { localStorage.clear(); localStorage.cntrSettings = JSON.stringify({ stockMode: true, language: 'en', currency: 'IDR' }); localStorage.cntrStockProducts = localStorage.cntrStockProductHistory = list; localStorage.cntrProducts = localStorage.cntrProductHistory = simple; localStorage['cntrMeta.tutorialDone'] = '1'; }, [JSON.stringify([STOCK[0]]), JSON.stringify([product('m', 'Miku', undefined, 5000)])]);
await page.reload();
await sleep(900);
await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
await sleep(300);
await page.locator('#productHistoryList .product-section[data-category="Poster"] .category-edit').click();
await sleep(300);
await page.press('#deleteCategoryBtn', 'Enter');
await sleep(300);
check('only category: says to add another first', (await page.textContent('#moveCategoryText')) === 'Add another category first' && (await page.isVisible('#moveCategoryCancelBtn')));
await page.close();

// A damaged old list holds the update back: Save and Delete only say categories are not saved, and change nothing.
{
  const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate((simple) => { localStorage.clear(); localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' }); localStorage.cntrProducts = localStorage.cntrProductHistory = simple; localStorage.cntrStockProductHistory = '{damaged'; localStorage['cntrMeta.tutorialDone'] = '1'; }, JSON.stringify(SIMPLE));
  await page.reload();
  await sleep(900);
  await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
  await sleep(300);
  await page.click('#productsAddBtn');
  await page.click('#addCategoryBtn');
  await sleep(300);
  await page.fill('#categoryName', 'Poster');
  await page.click('#saveCategoryBtn');
  await sleep(300);
  const state = () => page.evaluate(() => ({ message: document.querySelector('#confirmModalMessage').textContent, open: document.querySelector('#confirmModalOverlay').classList.contains('open'), screen: document.querySelector('.screen.active')?.id, toast: document.querySelector('#toast').textContent, stored: 'cntrCategories' in localStorage, rows: document.querySelectorAll('#productHistoryList .category-head').length }));
  const saved = await state();
  check('blocked: Save says not saved, no success, editor stays', saved.open && saved.message.includes('not saved') && saved.screen === 'categoryEditScreen' && !saved.toast.includes('Poster') && !saved.stored, saved);
  await page.click('#confirmModalConfirmBtn');
  await page.click('#closeCategoryBtn');
  await sleep(300);
  await page.click('#confirmModalConfirmBtn'); // Discard
  await sleep(300);
  check('blocked: nothing was added', (await state()).rows === 1, await state());
  await page.close();
}

{
  // Sold while its category was Simple, undone after it became Stock: no stock was taken, so none comes back (#11).
  const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  const poster = product('a', 'Poster Miku', 'Poster', 30000, 2);
  const counting = (value) => page.evaluate((v) => { localStorage.cntrCategories = JSON.stringify([{ name: 'Poster', counting: v, pricing: 'product' }]); }, value);
  await page.evaluate((list) => {
    localStorage.clear();
    localStorage.cntrProducts = localStorage.cntrProductHistory = list;
    localStorage['cntrMeta.tutorialDone'] = '1';
  }, JSON.stringify([poster]));
  await counting('simple');
  await page.reload();
  await sleep(900);
  const read = () => page.evaluate(() => ({ stock: JSON.parse(localStorage.cntrProducts)[0].stock, sales: JSON.parse(localStorage.cntrSales || '[]').map((sale) => sale.stockTaken) }));
  await page.click('.tile[data-product="Poster Miku"] [data-payment="Cash"][data-action="plus"]');
  await sleep(500);
  const sold = await read();
  await counting('stock');
  await page.reload();
  await sleep(900);
  await page.click('.tile[data-product="Poster Miku"] [data-payment="Cash"][data-action="minus"]');
  await sleep(500);
  const undone = await read();
  check('undo adds no stock to a sale that took none', sold.sales[0] === false && undone.sales.length === 0 && undone.stock === 2, { sold, undone });
  await page.close();
}

check('no page errors', errors.length === 0, errors);
await browser.close();
done();

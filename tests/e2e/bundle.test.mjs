// Bundles: set up per type in Products, pick on Sell, pay once, undo the whole bundle.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];
const product = (id, name, type, stock, extra = {}) => ({ id, name, type, price: 35000, cost: 7000, color: '#ff4d4d', stock, ...extra });
const PRODUCTS = [product('a', 'Poster Miku', 'Poster', 2), product('b', 'Poster Rin with a rather long name', 'Poster', 5), product('c', 'Keychain Miku', 'Keychain', 3)];

for (const [width, height] of [[320, 700], [412, 892], [1024, 700]]) {
  const at = `${width}px:`;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate((list) => {
    localStorage.clear();
    localStorage.cntrSettings = JSON.stringify({ stockMode: true, language: 'en', currency: 'IDR' });
    localStorage.cntrStockProducts = localStorage.cntrStockProductHistory = list;
    localStorage['cntrMeta.tutorialDone'] = '1';
  }, JSON.stringify(PRODUCTS));
  await page.reload();
  await sleep(900);
  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage[k] || '[]'), key);
  const tab = async (name) => { await page.click(`.tabbar .tab[data-tab="${name}"]`); await sleep(300); };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  await tab('productHistoryScreen');
  await page.click('#bundleList .list-row >> text=Bundle Poster');
  check(`${at} Save waits for both values`, await page.isDisabled('#bundleSaveBtn'));
  await page.fill('#bundleSize', '3');
  await page.fill('#bundlePrice', '100000');
  await page.click('#bundleSaveBtn');
  await sleep(400);
  check(`${at} bundle stored`, JSON.stringify(await stored('cntrStockBundles')) === '[{"type":"Poster","size":3,"price":100000}]');
  check(`${at} setup fits`, (await overflow()) === 0);

  await tab('salesScreen');
  const half = (name) => page.locator(`.tile[data-product="${name}"] .pay-add`).first();
  const [A, B] = [PRODUCTS[0].name, PRODUCTS[1].name];
  const heights = () => page.evaluate(() => [...document.querySelectorAll('.tile')].map((t) => Math.round(t.getBoundingClientRect().height)).join());
  const picked = () => page.evaluate(() => Number(document.querySelector('#bundleBar [role="status"]')?.textContent.split(' ')[0] ?? 0));
  const on = async () => { await page.click('#bundleSwitchRow'); await sleep(300); };
  const before = await heights();
  await on();
  await half(A).click();
  await half(A).click();
  await half(A).click();
  check(`${at} cannot pick more than the stock`, (await picked()) === 2 && (await stored('cntrSales')).length === 0);
  await page.locator(`.tile[data-product="${A}"] .pay-undo`).click();
  check(`${at} minus takes one pick back`, (await picked()) === 1);
  await half(A).click();
  check(`${at} tiles keep their size while picking`, (await heights()) === before, [before, await heights()]);
  await half(B).click();
  await sleep(300);
  check(`${at} bar fits`, (await overflow()) === 0 && (await page.locator('.bundle-pay .btn').count()) === 2);
  const clear = await page.evaluate(() => { const c = document.querySelector('.content'); c.scrollTo(0, 99999); const last = [...document.querySelectorAll('.tile')].pop(); return [last.getBoundingClientRect().bottom, document.querySelector('#bundleBar').getBoundingClientRect().top]; });
  check(`${at} the last tile scrolls clear of the bar`, clear[0] <= clear[1] + 1, clear);
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/bundle-${width}.png` });
  await page.locator('.bundle-pay .btn').first().dblclick();
  // The second tap of a double tap lands on the grid: no restock sheet, no undo, no sale.
  await half(A).click();
  check(`${at} taps right after paying are ignored`, !(await page.locator('#restockOverlay').evaluate((n) => n.classList.contains('open'))));
  await sleep(500);
  const sales = await stored('cntrSales');
  const stock = async () => (await stored('cntrStockProducts')).map((p) => p.stock).join();
  check(`${at} one bundle, shares add up`, sales.length === 3 && new Set(sales.map((s) => s.bundleId)).size === 1 && sales.reduce((n, s) => n + s.price, 0) === 100000, sales);
  check(`${at} each pick lowers its stock`, (await stock()) === '0,4,3', await stock());
  check(`${at} switch turns off`, !(await page.isChecked('#bundleToggle')) && !(await page.isVisible('#bundleBar')));
  await sleep(500);
  await page.locator(`.tile[data-product="${B}"] .pay-undo:not(:disabled)`).click();
  await page.click('#confirmModalConfirmBtn');
  await sleep(500);
  check(`${at} minus removes the whole bundle`, (await stored('cntrSales')).length === 0 && (await stock()) === '2,5,3', await stock());

  // A hold-drag while picking must not move tiles or reset how many are picked.
  await on();
  await half(A).click();
  await half(A).click();
  const order = () => page.evaluate(() => [...document.querySelectorAll('.tile')].map((n) => n.dataset.product).join());
  const first = await order();
  await page.evaluate(() => document.querySelector('.content').scrollTo(0, 0));
  const from = await page.locator(`.tile[data-product="${A}"] h2`).boundingBox();
  const to = await page.locator(`.tile[data-product="${B}"]`).boundingBox();
  await page.mouse.move(from.x + 5, from.y + 5);
  await page.mouse.down();
  await sleep(700);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 5, { steps: 12 });
  await page.mouse.up();
  await sleep(600);
  await half(A).click();
  check(`${at} no tile drag while picking, stock limit holds`, (await order()) === first && (await picked()) === 2, [first, await order(), await picked()]);
  await page.click('#bundleBar .bundle-bar-head .btn');
  await sleep(500);

  await on();
  await half(B).click();
  await tab('settingsScreen');
  await tab('salesScreen');
  check(`${at} leaving Sell drops the picks`, !(await page.isChecked('#bundleToggle')) && (await picked()) === 0);
  await on();
  await half(B).click();
  await page.click('#typeChips .type-chip:last-child');
  await sleep(300);
  check(`${at} changing type drops the picks`, (await picked()) === 0 && !(await page.isVisible('#bundleSwitchRow')));
  await page.close();
}

check('no page errors', errors.length === 0, errors);
await browser.close();
done();

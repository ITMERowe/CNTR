// Bundles: kept on a Stock category, picked on Sell, paid once, undone whole.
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
    localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' });
    localStorage.cntrProducts = localStorage.cntrProductHistory = list;
    localStorage.cntrCategories = JSON.stringify([
      { name: 'Poster', counting: 'stock', pricing: 'product', bundle: { size: 3, price: 100000 } },
      { name: 'Keychain', counting: 'stock', pricing: 'product' },
      { name: 'General', counting: 'simple', pricing: 'product' },
    ]);
    localStorage['cntrMeta.tutorialDone'] = '1';
  }, JSON.stringify(PRODUCTS));
  await page.reload();
  await sleep(900);
  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage[k] || '[]'), key);
  const tab = async (name) => { await page.click(`.tabbar .tab[data-tab="${name}"]`); await sleep(300); };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  check(`${at} the Poster category's bundle shows on Sell`, (await page.isVisible('#bundleSwitches')) && (await page.textContent('#bundleSwitches .type-chip >> nth=0')).startsWith('3 · '));
  check(`${at} Sell fits`, (await overflow()) === 0);
  const half = (name) => page.locator(`.tile[data-product="${name}"] .pay-add`).first();
  const [A, B] = [PRODUCTS[0].name, PRODUCTS[1].name];
  const heights = () => page.evaluate(() => [...document.querySelectorAll('.tile')].map((t) => Math.round(t.getBoundingClientRect().height)).join());
  const picked = () => page.evaluate(() => Number(document.querySelector('#bundleBar:not([hidden]) [role="status"]')?.textContent.split(' ')[0] ?? 0));
  const on = async () => { await page.click('#bundleSwitches .type-chip >> nth=0'); await sleep(300); };
  await on();
  const before = await heights();
  await half(A).click();
  await half(A).click();
  await half(A).click();
  check(`${at} cannot pick more than the stock`, (await picked()) === 2 && (await stored('cntrSales')).length === 0);
  await page.locator(`.tile[data-product="${A}"] .pay-undo`).click();
  check(`${at} minus takes one pick back`, (await picked()) === 1);
  await half(A).click();
  const cols = await page.evaluate(() => new Set([...document.querySelectorAll('.tile-pick')].map((n) => Math.round(n.getBoundingClientRect().left))).size);
  check(`${at} picking shows small tiles side by side, no pencil`, cols >= 2 && (await page.locator('.tile .tile-edit').count()) === 0, cols);
  check(`${at} tiles keep their size while picking`, (await heights()) === before, [before, await heights()]);
  await half(B).click();
  await sleep(300);
  check(`${at} bar fits`, (await overflow()) === 0 && (await page.locator('.bundle-pay .btn').count()) === 2);
  check(`${at} the sheet covers the tab bar`, await page.evaluate(() => Math.abs(document.querySelector('#bundleBar').getBoundingClientRect().bottom - innerHeight) <= 1));
  check(`${at} the bar pushes nothing down`, (await page.evaluate(() => getComputedStyle(document.querySelector('.content')).paddingTop)) === '0px');
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/bundle-${width}.png` });
  // A real double tap on Pay: the second tap lands where the bar was, which is now the grid or the chips: no restock sheet, no switch, no sale.
  const pay = await page.locator('.bundle-pay .btn').first().boundingBox();
  await page.mouse.dblclick(pay.x + pay.width / 2, pay.y + pay.height / 2);
  check(`${at} taps right after paying are ignored`, !(await page.locator('#restockOverlay').evaluate((n) => n.classList.contains('open'))));
  await sleep(500);
  const sales = await stored('cntrSales');
  const stock = async () => (await stored('cntrProducts')).map((p) => p.stock).join();
  check(`${at} one bundle, shares add up`, sales.length === 3 && new Set(sales.map((s) => s.bundleId)).size === 1 && sales.reduce((n, s) => n + s.price, 0) === 100000, sales);
  check(`${at} each pick lowers its stock`, (await stock()) === '0,4,3', await stock());
  check(`${at} switch turns off`, !(await page.locator('#bundleSwitches .type-chip[aria-pressed="true"]').count()) && !(await page.isVisible('#bundleBar')));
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
  const from = await page.locator(`.tile[data-product="${A}"] .product-name`).boundingBox();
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
  check(`${at} the tabs are under the sheet`, await page.evaluate(() => { const r = document.querySelector('.tabbar').getBoundingClientRect(); return innerWidth >= 720 || Boolean(document.elementFromPoint(innerWidth / 2, r.top + r.height / 2)?.closest('#bundleBar')); }));
  await page.click('#bundleBar .bundle-bar-head .btn');
  check(`${at} Cancel drops the picks`, !(await page.locator('#bundleSwitches .type-chip[aria-pressed="true"]').count()) && (await picked()) === 0);
  await sleep(500);
  await on();
  await half(B).click();
  await page.click('#typeChips .type-chip:nth-child(2)');
  await sleep(300);
  check(`${at} changing category drops the picks`, (await picked()) === 0 && !(await page.isVisible('#bundleSwitches')));

  // A bundle kept on a category that became Simple stays hidden.
  await page.evaluate(() => { const list = JSON.parse(localStorage.cntrCategories); list[0].counting = 'simple'; localStorage.cntrCategories = JSON.stringify(list); });
  await page.reload();
  await sleep(900);
  check(`${at} a Simple category's kept bundle is hidden`, !(await page.isVisible('#bundleSwitches')) && (await page.locator('#typeChips .type-chip[aria-pressed="true"]').textContent()) === 'Poster');

  // Several bundles: one switch each, one on at a time.
  await page.evaluate(() => { const list = JSON.parse(localStorage.cntrCategories); list[0].counting = 'stock'; list[0].bundles = [{ size: 2, price: 60000 }, { size: 5, price: 150000 }]; delete list[0].bundle; localStorage.cntrCategories = JSON.stringify(list); });
  await page.reload();
  await sleep(900);
  const switches = () => page.evaluate(() => [...document.querySelectorAll('#bundleSwitches .type-chip')].map((chip) => Number(chip.getAttribute('aria-pressed') === 'true')).join());
  await page.click('#bundleSwitches .type-chip >> nth=0');
  await page.click('#bundleSwitches .type-chip >> nth=1');
  await sleep(300);
  check(`${at} two bundles, one on at a time, the sheet follows it`, (await switches()) === '0,1' && (await page.textContent('#bundleBar .bundle-title strong')).includes('5'), await switches());
  await page.click('#bundleSwitches .type-chip >> nth=1');
  await sleep(500);
  check(`${at} tapping the active bundle turns it off`, (await switches()) === '0,0' && !(await page.isVisible('#bundleBar')), await switches());

  // Sold out last: the sold-out tile goes to the bottom, and a hand-made order can still be dragged.
  await page.evaluate(() => { for (const key of ['cntrProducts', 'cntrProductHistory']) { const list = JSON.parse(localStorage[key]); list[0].stock = 0; list.slice(1).forEach((p) => (p.stock = 5)); list.push({ ...list[1], id: 'd', name: 'Poster Len' }); localStorage[key] = JSON.stringify(list); } });
  await page.reload();
  await sleep(900);
  const shown = () => page.evaluate(() => [...document.querySelectorAll("#grid .tile")].map((n) => n.dataset.product));
  const started = await shown();
  await page.click('#sellMenuBtn');
  await page.click('label[for="soldOutLastToggle"]');
  await page.keyboard.press('Escape');
  await sleep(600);
  const moved = await shown();
  check(`${at} Sold out last moves the sold-out tile to the bottom`, started[0] === A && moved.at(-1) === A, [started, moved]);
  const grab = await page.locator(`#grid .tile[data-product="${moved[0]}"] .product-name`).boundingBox();
  const drop = await page.locator(`#grid .tile[data-product="${moved[1]}"]`).boundingBox();
  await page.mouse.move(grab.x + 5, grab.y + 5);
  await page.mouse.down();
  await sleep(700);
  await page.mouse.move(drop.x + drop.width / 2, drop.y + drop.height - 5, { steps: 12 });
  await page.mouse.up();
  await sleep(600);
  const dragged = await shown();
  check(`${at} with it on, a drag still lands where it was dropped`, dragged[0] === moved[1] && dragged[1] === moved[0] && dragged.at(-1) === A, [moved, dragged]);
  await page.close();
}

check('no page errors', errors.length === 0, errors);
await browser.close();
done();

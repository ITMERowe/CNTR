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
  await page.close();
}

check('no page errors', errors.length === 0, errors);
await browser.close();
done();

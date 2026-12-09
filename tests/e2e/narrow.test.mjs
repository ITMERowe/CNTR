// UI audit regressions: nothing runs off the side or gets cut on small and landscape phones.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const long = 'Poster Miku Hatsune Anniversary Limited Holographic Edition';
const products = [1, 2, 3].map((n) => ({ id: `p${n}`, name: `${long} ${n}`, type: 'Merchandise Eksklusif Acara', price: 80000, cost: 7000, color: '#ff4d4d', stock: 9, payments: ['Transfer', 'E-wallet'] }));
const event = (n) => ({ id: `e${n}`, name: `${long} Convention ${n}`, startedAt: '2026-10-01T03:00:00Z', endedAt: '2026-10-01T09:00:00Z', dayBreaks: [], products: [], sales: [], expenses: [] });

for (const [width, height] of [[320, 700], [640, 360], [780, 360]]) {
  const at = `${width}x${height}:`;
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(URL);
  await page.evaluate((data) => {
    localStorage.clear();
    for (const [key, value] of Object.entries(data)) localStorage[key] = JSON.stringify(value);
  }, {
    cntrSettings: { language: 'en', currency: 'IDR', theme: 'light' },
    cntrProducts: products,
    cntrProductHistory: products,
    cntrCategories: [{ name: products[0].type, counting: 'stock', pricing: 'product', bundle: { size: 6, price: 400000 } }, { name: 'General', counting: 'simple', pricing: 'product' }],
    cntrEvents: [event(1), event(2)],
    cntrSales: [1, 2, 3].map(() => ({ product: products[0].name, price: 80000, cost: 7000, payment: 'Transfer', timestamp: new Date().toISOString(), bundleId: 'b' })),
  });
  await page.reload();
  await sleep(900);
  const cut = (selector) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((n) => n.offsetParent && n.scrollWidth > n.clientWidth + 1).map((n) => `${n.textContent.slice(0, 20)} ${n.scrollWidth}>${n.clientWidth}`), selector);
  const none = async (name, selector) => { const found = await cut(selector); check(`${at} ${name}`, found.length === 0, found); };
  const tab = async (name) => { await page.click(`.tabbar .tab[data-tab="${name}"]`); await sleep(350); };

  await none('revenue not cut', '.hero-figure');
  await none('payment names not cut', '.pay-name');
  check(`${at} category chips fit or scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelectorAll('#typeChips .type-chip').length === 2));
  await page.click('#bundleSwitchRow');
  for (const n of [0, 0, 1, 1, 2, 2]) await page.locator('.tile .pay-add').nth(n).click();
  await sleep(400);
  await none('Sell does not scroll sideways', '.content');
  const room = await page.evaluate(() => document.querySelector('#bundleBar').getBoundingClientRect().top - document.querySelector('.content').getBoundingClientRect().top);
  check(`${at} tiles keep room above the pick bar`, room >= 120, room);
  check(`${at} each remove mark is visible`, await page.evaluate(() => [...document.querySelectorAll('.bundle-pick-x')].length === 3 && [...document.querySelectorAll('.bundle-pick')].every((n) => n.querySelector('.bundle-pick-x').getBoundingClientRect().right <= n.getBoundingClientRect().right)));
  check(`${at} one pick button per product`, await page.evaluate(() => [...document.querySelectorAll('.tile .tile-pay')].every((t) => t.querySelectorAll('.pay-add').length === 1)));
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/narrow-pick-${width}.png` });
  await page.click('#bundleBar .bundle-bar-head .btn');

  await tab('productHistoryScreen');
  await none('category name wraps', '#categoryList .list-title');
  await tab('historyScreen');
  await none('recent sale line keeps the time', '#historyRecentSales .list-sub');
  await page.click('#compareEventsBtn');
  await sleep(400);
  await none('compare sheet fits', '#compareModalOverlay .sheet');
  await page.close();
}
await browser.close();
done();

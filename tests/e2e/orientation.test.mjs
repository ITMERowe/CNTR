// Both gachas ask for portrait when they open and hand rotation back when they close (fake native bridge).
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__turns = [];
  window.androidBridge = { postMessage: () => {} };
  window.Capacitor = {
    PluginHeaders: [
      { name: 'Screen', methods: [{ name: 'portrait', rtype: 'promise' }] },
      { name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, { name: 'getInfo', rtype: 'promise' }] },
    ],
    nativeCallback: () => 'cb',
    nativePromise: async (plugin, method, options) => {
      if (plugin === 'Screen') window.__turns.push(options.on);
      return {};
    },
  };
});
await page.goto(URL);
await page.evaluate(() => {
  localStorage.clear();
  localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' });
  const pin = { group: 'Pin', price: 15000, cost: 1000, color: '#b85dff', payments: ['Cash', 'QRIS'], gacha: true };
  localStorage.cntrProducts = JSON.stringify([
    { ...pin, id: 'a', name: 'Pin Common' },
    { ...pin, id: 'b', name: 'Pin Secret' },
    { id: 'k', name: 'Keychain', price: 20000, cost: 9000, color: '#30c7ff' },
    { id: 'l', name: 'Lucky', price: 15000, cost: 0, color: '#51c43f', payments: ['Cash'], prizes: [{ productId: 'k', weight: 1 }] },
  ]);
});
await page.reload();
await sleep(800);
const turns = () => page.evaluate(() => window.__turns.splice(0).join());
check('nothing turns the screen at start', (await turns()) === '');

await page.click('.tile-group [data-payment="Cash"][data-action="plus"]');
await sleep(500);
check('the wheel opens upright', (await turns()) === 'true');
await page.click('#gachaCloseBtn');
await sleep(300);
check('cancelling the wheel hands rotation back', (await turns()) === 'false');
await page.click('.tile-group [data-payment="Cash"][data-action="plus"]');
await sleep(500);
await page.click('#gachaBox');
await page.click('#gachaGoBtn');
await sleep(300);
check('a spun wheel hands rotation back on Done', (await turns()) === 'true,false');

await page.click('.tile[data-product="Lucky"] [data-payment="Cash"][data-action="plus"]');
await page.frameLocator('#capsuleFrame').locator('#mc').waitFor({ timeout: 20000 });
check('the capsule machine opens upright', (await turns()) === 'true');
await page.click('#capsuleCloseBtn');
await sleep(300);
check('closing the machine hands rotation back', (await turns()) === 'false');

check('no errors', errors.length === 0, errors);
await browser.close();
done();

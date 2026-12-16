// Variant pictures (stored once in cntrPictures, kept by backup and restore), the editor's variant cards at 320 and
// 390px, a sale made with storage full, and Android back on the variant, Add and category screens.
import { readFileSync } from 'node:fs';
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];

const variant = (id, name, extra) => ({ id, name: `Poster ${name}`, group: 'Poster', type: 'Prints', price: 1500000, cost: 1250000, stock: 5, color: '#f76495', payments: ['Cash', 'QRIS'], ...extra });
const PRODUCTS = JSON.stringify([variant('a', 'A3'), variant('b', 'A4', { stock: 0 }), { id: 'm', name: 'Mug', price: 20000, cost: 5000, color: '#31b500', payments: ['Cash'] }]);
const CATEGORIES = JSON.stringify([{ name: 'General', counting: 'simple', pricing: 'product' }, { name: 'Prints', counting: 'stock', pricing: 'product' }]);
// A 40x40 picture, made in the page so the app's own shrink step reads a real file.
const pictureFile = async (page) => Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 40, height: 40 }); c.getContext('2d').fillRect(0, 0, 20, 40); return c.toDataURL('image/png').split(',')[1]; }), 'base64');

async function open(width, native = false) {
  const page = await browser.newPage({ viewport: { width, height: 860 }, acceptDownloads: true });
  page.on('pageerror', (e) => errors.push(e.message));
  if (native) {
    await page.addInitScript(() => {
      window.__calls = [];
      window.androidBridge = { postMessage: () => {} };
      window.Capacitor = {
        PluginHeaders: [{ name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' }, { name: 'minimizeApp', rtype: 'promise' }, { name: 'getInfo', rtype: 'promise' }] }],
        nativeCallback: (pluginId, methodName, options, cb) => { window.__calls.push({ methodName, options, cb }); return 'cb'; },
        nativePromise: async () => ({}),
      };
    });
  }
  await page.goto(URL);
  await page.evaluate(([p, c]) => { localStorage.clear(); localStorage.cntrProducts = p; localStorage.cntrProductHistory = p; localStorage.cntrCategories = c; }, [PRODUCTS, CATEGORIES]);
  await page.reload();
  await sleep(700);
  return page;
}

const tab = async (page, id) => { await page.click(`.tabbar .tab[data-tab="${id}"]`); await sleep(250); };
const editGroup = async (page) => { await tab(page, 'productHistoryScreen'); await page.click('.product-group-wrap .group-edit'); await sleep(250); };
const stored = (page) => page.evaluate(() => ({ pictures: JSON.parse(localStorage.cntrPictures ?? '{}'), lists: localStorage.cntrProducts + localStorage.cntrProductHistory }));
async function addPicture(page) {
  const chooser = page.waitForEvent('filechooser');
  await page.click('#editVariants .variant-picture-add >> nth=0');
  await (await chooser).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: await pictureFile(page) });
  await sleep(400);
}

for (const width of [320, 390]) {
  const page = await open(width);
  await editGroup(page);
  await addPicture(page);
  const layout = await page.evaluate(() => {
    const row = document.querySelector('#editVariants .variant-row').getBoundingClientRect();
    const inside = [...document.querySelectorAll('#editVariants .variant-row:first-child :is(img, input, button):not([hidden])')].every((n) => { const r = n.getBoundingClientRect(); return r.left > row.left && r.right < row.right && r.top > row.top && r.bottom < row.bottom; });
    const clipped = [...document.querySelectorAll('#editVariants .variant-num input')].filter((i) => !i.hidden && i.scrollWidth > i.clientWidth).map((i) => i.value);
    return { inside, clipped, picture: document.querySelector('.variant-picture-add').getBoundingClientRect().width, wide: document.documentElement.scrollWidth > innerWidth };
  });
  check(`${width}px variant card: 56px picture, 7-digit prices whole, nothing on the border`, layout.inside && !layout.clipped.length && layout.picture === 56 && !layout.wide, layout);
  if (process.env.CNTR_SHOTS) await page.locator('#variantsField').screenshot({ path: `${process.env.CNTR_SHOTS}/editor-${width}.png` });
  await page.click('#saveProductBtn');
  await sleep(500);
  const saved = await stored(page);
  check(`${width}px the picture is stored once, outside the product lists`, saved.pictures.a?.startsWith('data:image/webp') && !saved.lists.includes('data:image'), Object.keys(saved.pictures));

  await tab(page, 'salesScreen');
  await page.click('.type-chip:has-text("Prints")');
  await page.click('.tile-group .pay-add[data-payment="Cash"]');
  await sleep(350);
  const sheet = await page.evaluate(() => ({ img: !!document.querySelector('.variant-card[data-variant="Poster A3"] img'), out: document.querySelector('.variant-card[data-variant="Poster A4"]').textContent }));
  check(`${width}px the sheet shows picture, price, and a sold-out variant as Add`, sheet.img && /Sold out/.test(sheet.out) && /Add/.test(sheet.out) && /1\.500\.000/.test(sheet.out), sheet);
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/sheet-${width}.png` });
  await page.click('.variant-card[data-variant="Poster A4"]');
  await sleep(350);
  check(`${width}px a sold-out card opens Restock`, await page.evaluate(() => document.querySelector('#restockOverlay').classList.contains('open')));
  await page.fill('#restockInput', '2');
  await page.click('#restockAddBtn');
  await sleep(300);

  if (width === 390) {
    await page.click('.tile-group .pay-add[data-payment="Cash"]');
    await page.click('.variant-card[data-variant="Poster A3"]');
    await sleep(350);
    await tab(page, 'settingsScreen');
    const download = page.waitForEvent('download');
    await page.click('#exportBackupBtn');
    const backup = readFileSync(await (await download).path(), 'utf8');
    await page.click('#confirmModalConfirmBtn');
    check('the backup holds the picture once', backup.split('data:image/webp').length === 2);
    await page.evaluate(() => localStorage.removeItem('cntrPictures'));
    const chooser = page.waitForEvent('filechooser');
    await page.click('#restoreBackupBtn');
    await (await chooser).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
    await sleep(400);
    await page.click('#confirmModalConfirmBtn');
    await page.waitForLoadState('load');
    await sleep(900);
    check('restore brings the picture back', (await stored(page)).pictures.a?.startsWith('data:image/webp'));
    await tab(page, 'eventScreen');
    await page.click('#endEventBtn');
    await page.click('#saveModalSaveBtn');
    await page.click('#confirmModalConfirmBtn');
    await sleep(600);
    const ended = await page.evaluate(() => localStorage.cntrEvents);
    check('a past event keeps no picture', ended.includes('Poster A3') && !ended.includes('data:image'));
  }
  await page.close();
}

// A JPEG kept by an older version becomes a smaller WebP at launch; one that can't be read stays.
{
  const page = await open(390);
  await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 320 });
    const context = canvas.getContext('2d');
    for (let x = 0; x < 320; x += 4) { context.fillStyle = `hsl(${x} 70% 50%)`; context.fillRect(x, 0, 4, 320); }
    const list = JSON.parse(localStorage.cntrProducts);
    const withId = list.map((p, i) => ({ ...p, id: p.id ?? `old${i}` }));
    localStorage.cntrProducts = localStorage.cntrProductHistory = JSON.stringify(withId);
    localStorage.cntrPictures = JSON.stringify({ [withId[0].id]: canvas.toDataURL('image/jpeg', 0.95), [withId[1].id]: 'data:image/jpeg;base64,AAAA' });
  });
  await page.reload();
  await sleep(900);
  const after = Object.values((await stored(page)).pictures).map((value) => value.slice(0, 15));
  check('an old JPEG is recompressed to WebP, an unreadable one is kept', after.join() === 'data:image/webp,data:image/jpeg', after);
  await page.close();
}

// Storage full: a picture saved earlier fills it, then a Stock sale must still be written.
{
  const page = await open(390);
  await page.evaluate(() => {
    // Anything but the money keys no longer fits, as when pictures have filled the quota.
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (/^cntrProduct|^cntrPictures/.test(key)) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      real.call(this, key, value);
    };
  });
  await page.click('.tile[data-product="Mug"] .pay-add');
  await page.click('.type-chip:has-text("Prints")');
  await page.click('.tile-group .pay-add[data-payment="Cash"]');
  await page.click('.variant-card[data-variant="Poster A3"]');
  await sleep(400);
  await page.click('.type-chip:has-text("General")');
  await page.click('.tile[data-product="Mug"] .pay-add');
  await sleep(300);
  await page.reload();
  await sleep(700);
  const sales = await page.evaluate(() => JSON.parse(localStorage.cntrSales ?? '[]').map((s) => s.product));
  check('storage full: every sale is saved, including after a write that failed', sales.join() === 'Mug,Poster A3,Mug', sales);
  await page.close();
}

// Android back.
{
  const page = await open(390, true);
  const back = async () => {
    await page.evaluate(() => window.__calls.find((c) => c.methodName === 'addListener' && (c.options?.eventName ?? c.options) === 'backButton').cb({ canGoBack: false }));
    await sleep(350);
  };
  const where = () => page.evaluate(() => [document.querySelector('.screen.active').id, document.querySelector('.sheet-overlay.open')?.id, document.querySelector('#colorPickerMenu.open') && 'picker'].filter(Boolean).join('+'));
  await page.click('.type-chip:has-text("Prints")');
  await page.click('.tile-group .pay-add[data-payment="Cash"]');
  await sleep(300);
  await back();
  check('back closes the variant sheet', (await where()) === 'salesScreen', await where());
  await tab(page, 'productHistoryScreen');
  await page.click('#productsAddBtn');
  await sleep(300);
  await back();
  check('back closes the Add sheet', (await where()) === 'productHistoryScreen', await where());
  await page.click('#productsAddBtn');
  await page.click('#addCategoryBtn');
  await sleep(300);
  await page.click('#categoryColorSlot #colorField');
  await sleep(200);
  await back();
  check('back closes the category colour picker first', (await where()) === 'categoryEditScreen', await where());
  await page.close();
}

check('no page errors', !errors.length, errors);
await browser.close();
done();

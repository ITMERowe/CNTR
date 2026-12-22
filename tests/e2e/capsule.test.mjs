// The capsule gacha: a product with prizes from existing products and categories; the pull, its sale, stock and undo.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];
const shots = process.env.CNTR_SHOTS;
const page = await browser.newPage({ viewport: { width: 394, height: 800 } });
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(URL);
await page.evaluate(() => {
  localStorage.clear();
  localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' });
  localStorage.cntrProducts = JSON.stringify([
    { id: 'a', name: 'Keychain', price: 20000, cost: 9000, color: '#30c7ff' },
    { id: 'b', name: 'Sticker', price: 5000, cost: 1000, color: '#51c43f' },
  ]);
});
await page.reload();
await sleep(700);
const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);

// The editor: Gacha, Capsule, pick prizes.
await page.click('#openProductEdit');
await page.fill('#editName', 'Lucky');
await page.fill('#editPrice', '15000');
await page.click('label[for="editGachaToggle"]');
await page.click('#gachaLook [data-value="capsule"]');
await sleep(200);
check('capsule keeps a single product, hides cost, shows prizes', !(await page.isChecked('#editGroupToggle')) && (await page.isVisible('#prizeOpenBtn')) && !(await page.isVisible('#editCost')));
await page.click('#saveProductBtn');
await sleep(200);
check('saving with no prize is refused', !(await stored('cntrProducts')).some((p) => p.name === 'Lucky'));
await page.click('#prizeOpenBtn');
check('categories start folded', !(await page.isVisible('.prize-row[data-product="a"]')));
check('the columns are named', (await page.locator('.prize-header span').allTextContents()).join() === 'Prizes,Weight,Grand');
await page.click('summary.prize-row .prize-name');
await page.locator('summary.prize-row .prize-tick').check();
check('a whole category shows its count and chance, and greys its items', (await page.textContent('summary.prize-row .prize-note')) === '2 items · 100%' && (await page.isDisabled('.prize-row[data-product="a"] .prize-tick')));
await page.locator('summary.prize-row .prize-tick').uncheck();
await page.locator('.prize-row[data-product="a"] .prize-tick').check();
const png = Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#51c43f'; x.fillRect(0, 0, 200, 200); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
const chooser = page.waitForEvent('filechooser');
await page.locator('.prize-row[data-product="a"] .variant-picture-add').click();
await (await chooser).setFiles({ name: 'p.png', mimeType: 'image/png', buffer: png });
await page.locator('.prize-row[data-product="a"][data-image]').waitFor({ timeout: 5000 }).catch(() => {});
check('the row shows the picked picture', (await page.locator('.prize-row[data-product="a"] .variant-picture img').count()) === 1, await page.locator('#toast').textContent());
await page.fill('#prizeSearch', 'zzz');
check('search hides what does not match', !(await page.isVisible('summary.prize-row')));
await page.fill('#prizeSearch', 'Keychain');
check('search finds an item', await page.isVisible('.prize-row[data-product="a"]'));
if (shots) await page.screenshot({ path: `${shots}/capsule-editor.png` });
await page.click('#prizeDoneBtn');
check('the editor counts the picked prizes', (await page.textContent('#prizeSummary')) === '1 item', await page.textContent('#prizeSummary'));
await page.click('#saveProductBtn');
await sleep(400);
check('the gacha tile says it is one', (await page.locator('.tile[data-product="Lucky"] .tile-gacha').count()) === 1);
check('a plain product has no tile icon', (await page.locator('.tile:not(.tile-group) [aria-label="Variant"]').count()) === 0);
const lucky = (await stored('cntrProducts')).find((p) => p.name === 'Lucky');
check('the prize picture is saved with its product', Boolean((await stored('cntrPictures')).a), Object.keys(await stored('cntrPictures')));
check('saved with its prize pool', lucky?.prizes?.length === 1 && lucky.prizes[0].productId === 'a' && lucky.price === 15000, lucky);

// The pull.
await page.click('.tile[data-product="Lucky"] [data-payment="Cash"][data-action="plus"]');
const frame = page.frameLocator('#capsuleFrame');
await frame.locator('#mc').waitFor({ timeout: 20000 });
await sleep(2500);
check('nothing is sold before the machine is tapped', (await stored('cntrSales')).length === 0);
if (shots) await page.screenshot({ path: `${shots}/capsule-ready.png` });
await frame.locator('#mc').click();
await sleep(400);
const sales = await stored('cntrSales');
check('the prize is sold at the pull price with its own cost', sales.length === 1 && sales[0].product === 'Keychain' && sales[0].price === 15000 && sales[0].cost === 9000 && sales[0].gachaId === lucky.id, sales);
check('the screen cannot be closed mid-pull', !(await page.isVisible('#capsuleCloseBtn')));
// A second tap hurries the show along.
await frame.locator('#mc').dispatchEvent('pointerdown');
const hurried = Date.now();
await frame.locator('#result.show').waitFor({ timeout: 30000 });
check('a tap during the pull skips to the prize', Date.now() - hurried < 3000, Date.now() - hurried);
check('the result names the prize', (await frame.locator('#rName').textContent()) === 'Keychain');
if (shots) await page.screenshot({ path: `${shots}/capsule-result.png` });
await frame.locator('#again').click();
await sleep(900);
check('Done closes it', !(await page.evaluate(() => document.querySelector('#capsuleOverlay').classList.contains('open'))));
const count = (name) => page.evaluate((n) => document.querySelector(`.tile[data-product="${n}"] [data-counter-for="Cash"]`)?.textContent, name);
check('the pull counts on the capsule tile, not the prize tile', (await count('Lucky')) === '1' && (await count('Keychain')) === '0');
await page.click('.tile[data-product="Lucky"] .pay-undo[data-payment="Cash"]');
await sleep(300);
check("the capsule's minus takes the pull back", (await stored('cntrSales')).length === 0);
check('no errors', !errors.length, errors);
await browser.close();
done();

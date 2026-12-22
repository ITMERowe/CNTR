// Gacha: the editor's switch, the wheel, the sale it records, undo, sold-out variants and reduced motion.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];
const shots = process.env.CNTR_SHOTS;

async function open(reducedMotion = 'no-preference', width = 320, setup = {}) {
  const page = await browser.newPage({ viewport: { width, height: 640 }, reducedMotion });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate((extra) => {
    localStorage.clear();
    localStorage.cntrSettings = JSON.stringify({ language: 'en', currency: 'IDR' });
    Object.assign(localStorage, extra);
  }, setup);
  await page.reload();
  await sleep(700);
  return page;
}
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);

// The editor: Gacha turns Group with variants on; one spin price; a weight and grand prize per variant.
{
  const page = await open();
  await page.click('#openProductEdit');
  await sleep(200);
  await page.click('label[for="editGachaToggle"]');
  await sleep(200);
  check('editor: Gacha turns Group with variants on', (await page.isChecked('#editGroupToggle')) && (await page.isVisible('#editSpinPrice')));
  await page.fill('#editGroup', 'Pin');
  const rows = page.locator('#editVariants .variant-row');
  check('editor: variant rows have a weight and no price of their own', (await rows.first().locator('input[aria-label="Weight"]').isVisible()) && !(await rows.first().locator('input').nth(1).isVisible()));
  await page.fill('#editSpinPrice', '15000');
  await rows.nth(0).locator('input').first().fill('Common');
  await rows.nth(1).locator('input').first().fill('Secret');
  await rows.nth(0).locator('input[aria-label="Weight"]').fill('9');
  await rows.nth(1).locator('.variant-grand').click();
  if (shots) await page.screenshot({ path: `${shots}/gacha-editor.png`, fullPage: true });
  await page.click('#saveProductBtn');
  await sleep(300);
  const saved = await stored(page, 'cntrProducts');
  check('editor: saved with one price, weights and the grand prize', saved.length === 2 && saved.every((p) => p.gacha && p.price === 15000) && saved[0].weight === 9 && saved[1].weight === 1 && saved[1].grandPrize === true, saved);
  await page.close();
}

const PINS = (extra = [{}, {}]) =>
  JSON.stringify([
    { id: 'a', name: 'Pin Common', group: 'Pin', price: 15000, cost: 1000, color: '#b85dff', payments: ['Cash', 'QRIS'], gacha: true, weight: 3, ...extra[0] },
    { id: 'b', name: 'Pin Secret', group: 'Pin', price: 15000, cost: 5000, color: '#b85dff', payments: ['Cash', 'QRIS'], gacha: true, weight: 1, grandPrize: true, ...extra[1] },
  ]);

for (const reducedMotion of ['no-preference', 'reduce']) {
  const page = await open(reducedMotion, 320, { cntrProducts: PINS() });
  const at = `wheel (${reducedMotion}):`;
  const wheel = () =>
    page.evaluate(() => ({
      open: document.querySelector('#gachaOverlay').classList.contains('open'),
      go: document.querySelector('#gachaGoBtn').textContent,
      result: document.querySelector('#gachaResult strong')?.textContent ?? '',
      slices: document.querySelectorAll('#gachaWheel path:not(.gacha-fold)').length,
      names: [...document.querySelectorAll('#gachaWheel text')].map((node) => node.textContent).join(),
      offCentre: (() => { const box = document.querySelector('.gacha-box').getBoundingClientRect(); return Math.abs(box.top + box.height / 2 - window.innerHeight / 2); })(),
      overflow: document.querySelector('.gacha-sheet').scrollWidth > window.innerWidth,
    }));
  await page.click('.tile [data-payment="Cash"][data-action="plus"]');
  await sleep(400);
  const ready = await wheel();
  check(`${at} a half opens the wheel: 4 equal slices with names on them, centred`, ready.open && ready.slices === 4 && ready.names.split(',').filter((n) => n === 'Common').length === 3 && ready.names.includes('★ Secret') && ready.offCentre < 2 && !ready.overflow, ready);
  check(`${at} nothing is sold yet`, (await stored(page, 'cntrSales')).length === 0);
  if (shots && reducedMotion === 'reduce') await page.screenshot({ path: `${shots}/gacha-ready.png` });
  await page.click('#gachaBox');
  await sleep(100);
  const sales = await stored(page, 'cntrSales');
  check(`${at} the sale is saved when Spin is pressed`, sales.length === 1 && sales[0].payment === 'Cash' && sales[0].price === 15000, sales);
  if (reducedMotion === 'no-preference') {
    check(`${at} it is still spinning, no button yet`, (await wheel()).result === '' && !(await page.isVisible('#gachaGoBtn')));
    await page.click('#gachaBox', { force: true });
  }
  await sleep(200);
  const shown = await wheel();
  check(`${at} the result names the variant that was sold`, shown.go === 'Done' && `Pin ${shown.result}` === sales[0].product, shown);
  const under = await page.evaluate(() => {
    const turn = new DOMMatrix(getComputedStyle(document.querySelector('#gachaWheel')).transform);
    const angle = ((-Math.atan2(turn.b, turn.a) * 180) / Math.PI + 360) % 360;
    return document.querySelectorAll('#gachaWheel text')[Math.floor(angle / 90)].textContent.replace('★ ', '');
  });
  check(`${at} the pointer rests on that variant's slice`, under === shown.result, [under, shown.result]);
  if (shots && reducedMotion === 'reduce') await page.screenshot({ path: `${shots}/gacha-result.png` });
  await page.click('#gachaGoBtn');
  await sleep(400);
  check(`${at} Done closes it and the tile counts the sale`, !(await wheel()).open && (await page.textContent('[data-counter-for="Cash"]')) === '1');
  await page.click('.tile .pay-undo[data-payment="Cash"]');
  await sleep(200);
  check(`${at} the half's minus takes the spin back`, (await stored(page, 'cntrSales')).length === 0);
  await page.click('.tile [data-payment="QRIS"][data-action="plus"]');
  await sleep(300);
  await page.click('#gachaCloseBtn');
  await sleep(300);
  check(`${at} Cancel before Spin sells nothing`, !(await wheel()).open && (await stored(page, 'cntrSales')).length === 0);
  await page.close();
}

// The wheel's two options: one sized wedge per variant, and the chances printed.
{
  const page = await open('reduce', 320, { cntrProducts: PINS([{ wheelSized: true, showOdds: true }, { wheelSized: true, showOdds: true }]) });
  await page.click('.tile [data-payment="Cash"][data-action="plus"]');
  await sleep(500);
  const names = await page.locator('#gachaWheel text').allTextContents();
  check('options: one wedge each, with its chance', (await page.locator('#gachaWheel path:not(.gacha-fold)').count()) === 2 && names.join() === 'Common 75%,★ Secret 25%', names);
  await page.click('#gachaBox');
  await sleep(200);
  check('options: the sized wheel sells the variant it names', `Pin ${await page.textContent('#gachaResult strong')}` === (await stored(page, 'cntrSales'))[0].product);
  await page.close();
}

// Stock: a sold-out variant leaves the wheel.
{
  const page = await open('reduce', 412, {
    cntrCategories: JSON.stringify([{ name: 'General', counting: 'stock', pricing: 'product' }]),
    cntrProducts: PINS([{ stock: 5 }, { stock: 0 }]),
  });
  await page.click('.tile [data-payment="Cash"][data-action="plus"]');
  await sleep(500);
  check('stock: the sold-out variant is off the wheel', (await page.locator('#gachaWheel text').allTextContents()).every((name) => name === 'Common'));
  await page.click('#gachaBox');
  await sleep(200);
  check('stock: the win takes 1 from stock', (await stored(page, 'cntrProducts'))[0].stock === 4);
  await page.close();
}

check('no uncaught exceptions', !errors.length, errors);
await browser.close();
done();

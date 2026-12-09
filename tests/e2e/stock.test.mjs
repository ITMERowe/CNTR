// Stock mode: the Settings switch, its own product list, stock on tiles, block at 0, restock, undo; Simple mode untouched.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];

for (const [width, height] of [[320, 700], [412, 892], [1024, 700]]) {
  const at = `${width}px:`;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(900);

  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);
  const tab = (id) => page.click(`.tabbar .tab[data-tab="${id}"]`);
  const save = async () => { await page.click('#saveProductBtn'); await sleep(300); };
  const add = async () => { await tab('salesScreen'); await page.click('#openProductEdit'); await sleep(200); };
  const mode = async () => { await tab('settingsScreen'); await page.click('label[for="stockModeToggle"]'); await sleep(200); await tab('salesScreen'); await sleep(200); };
  const stock = async (name) => (await stored('cntrStockProducts')).find((p) => p.name === name)?.stock;
  const half = (name) => page.locator(`.pay-add[data-payment="Cash"][aria-label*="${name}"]`);
  const overflow = () => page.evaluate(() => [...document.querySelectorAll('.screen.active *')].filter((node) => !node.closest('.type-chips:not(.type-chips-wrap), .color-picker') && node.getBoundingClientRect().right > window.innerWidth + 1).length);

  await add();
  await page.fill('#editName', 'Mug');
  await page.fill('#editPrice', '40000');
  await save();
  await mode();
  check(`${at} stock mode starts with its own empty list`, (await page.locator('.tile').count()) === 0);

  await add();
  await page.click('#typeOptions .type-chip:last-child');
  await page.fill('#editType', 'Poster');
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
  check(`${at} saved under its type with stock`, (await stock('Poster Miku A4')) === 1, await stored('cntrStockProducts'));
  check(`${at} tile shows no stock label while there is stock`, (await page.locator('.tile-stock').count()) === 0);

  const heightBefore = (await page.locator('.tile').boundingBox()).height;
  await half('Poster Miku A4').click();
  await sleep(200);
  const heightAfter = (await page.locator('.tile').boundingBox()).height;
  check(`${at} selling out never grows the tile`, heightAfter <= heightBefore + 1, [heightBefore, heightAfter]);
  check(`${at} a sale lowers stock`, (await stock('Poster Miku A4')) === 0);
  check(`${at} sold out blocks the sale and offers restock`, (await page.locator('.pay.is-out').count()) === 2);
  check(`${at} sold out fits`, (await overflow()) === 0);
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/soldout-${width}.png` });
  await page.click('.pay-undo:not(:disabled)');
  await sleep(500);
  check(`${at} undo gives it back`, (await stock('Poster Miku A4')) === 1);

  await half('Poster Miku A4').click();
  await sleep(200);
  await page.locator('.pay.is-out .pay-add').first().click();
  await page.fill('#restockInput', '10');
  await page.click('#restockAddBtn');
  await sleep(300);
  check(`${at} restock adds the typed amount`, (await stock('Poster Miku A4')) === 10);
  if (process.env.CNTR_SHOTS) await page.screenshot({ path: `${process.env.CNTR_SHOTS}/stock-${width}.png` });

  // A second type, same character name, as a single product.
  await add();
  await page.click('#typeOptions .type-chip:last-child');
  await page.fill('#editType', 'Keychain');
  if (await page.isChecked('#editGroupToggle')) await page.click('label[for="editGroupToggle"]');
  await page.fill('#editName', 'Miku');
  await page.fill('#editPrice', '45000');
  await page.fill('#editStock', '3');
  await save();
  check(`${at} two type chips`, (await page.locator('#typeChips .type-chip').count()) === 2);
  check(`${at} only the picked type's tiles`, (await page.locator('.tile').count()) === 1 && (await stock('Keychain Miku')) === 3);

  // A new product in a type with a group starts with that group's rows, stock empty.
  await page.click('#typeChips .type-chip:first-child');
  await add();
  const copied = await page.evaluate(() => [...document.querySelectorAll('#editVariants .variant-row input')].map((i) => i.value).join('|'));
  check(`${at} new character copies variants, not stock`, copied.startsWith('A4|') && copied.endsWith('|'), copied);
  await page.click('label[for="editGroupToggle"]');
  check(`${at} the group switch still turns off`, !(await page.isChecked('#editGroupToggle')));
  await page.click('#closeEditBtn');
  await sleep(200);

  await mode();
  check(`${at} Simple mode keeps its product and has no chips`, (await page.locator('.tile').count()) === 1 && !(await page.isVisible('#typeChips')) && (await page.locator('.tile-stock').count()) === 0);
  check(`${at} Simple list untouched`, (await stored('cntrProducts')).map((p) => p.name).join() === 'Mug');
  check(`${at} sales are shared`, (await stored('cntrSales')).length === 1);
  // Import: a backup's new products are added to their own mode; a name already here stays as it is.
  const backup = { app: 'CNTR', format: 1, data: {
    cntrProducts: [{ id: 'x', name: 'mug', price: 1, cost: 0, color: '#000000' }, { id: 'y', name: 'Pin', price: 5000, cost: 0, color: '#ff4d4d' }],
    cntrStockProducts: [{ id: 'z', name: 'Print Rin', type: 'Print', price: 9000, cost: 0, color: '#4f6eff', stock: 4 }],
  } };
  await tab('settingsScreen');
  const chooser = page.waitForEvent('filechooser');
  await page.click('#importProductsBtn');
  await (await chooser).setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await sleep(300);
  await Promise.all([page.waitForEvent('load'), page.click('#confirmModalConfirmBtn')]);
  await sleep(900);
  const simple = await stored('cntrProducts');
  check(`${at} import adds the new product and keeps mine`, simple.map((p) => p.name).join() === 'Mug,Pin' && simple[0].price === 40000, simple);
  check(`${at} imported stock product lands in Stock mode`, (await stock('Print Rin')) === 4 && (await stock('Poster Miku A4')) === 10);
  check(`${at} import leaves sales alone`, (await stored('cntrSales')).length === 1);
  await page.close();
}

check('no page errors', !errors.length, errors);
await browser.close();
done();

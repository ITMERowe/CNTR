// Product groups: made in one editor page (Group switch on: group name + variant rows); one Sell tile per group, its halves open a variant sheet.
import { URL, checks, launch, sleep } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const errors = [];

for (const width of [412, 1280]) {
  const at = `${width}px:`;
  const page = await browser.newPage({ viewport: { width, height: 892 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(900);

  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);
  const product = async (name) => (await stored('cntrProducts')).find((p) => p.name === name);
  const names = async () => (await stored('cntrProducts')).map((p) => p.name).join();
  const tiles = () => page.evaluate(() => [...document.querySelectorAll('.tile')].map((tile) => tile.dataset.group ?? tile.dataset.product));
  const screen = () => page.evaluate(() => document.querySelector('.screen.active').id);
  const toast = () => page.textContent('#toast');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#editVariants .variant-row')].map((row) => [...row.querySelectorAll('input')].filter((i) => !i.hidden).map((i) => i.value).join('|')));
  const fillRow = async (i, variant, price, cost = '') => {
    while ((await page.locator('#editVariants .variant-row').count()) <= i) await page.click('#addVariantBtn');
    const row = page.locator('#editVariants .variant-row').nth(i);
    await row.locator('input').nth(0).fill(variant);
    await row.locator('input').nth(1).fill(String(price));
    await row.locator('input').nth(2).fill(String(cost));
  };
  const removeRow = (variant) => page.evaluate((v) => [...document.querySelectorAll('#editVariants .variant-row')].find((row) => row.querySelector('input').value === v).querySelector('.variant-remove').click(), variant);
  const save = async () => { await page.click('#saveProductBtn'); await sleep(250); };
  const openNew = async () => { await page.click('.tabbar .tab[data-tab="salesScreen"]'); await page.click('#openProductEdit'); await sleep(150); };
  // Opens the editor from the Products tab (what the Sell pencil does too: openProductEditor on that product).
  const openFromProducts = async (name) => { await page.click('.tabbar .tab[data-tab="productHistoryScreen"]'); const folded = page.locator(`details.product-group:not([open]):has([data-name="${name}"]) summary`); if (await folded.count()) await folded.click(); const group = page.locator(`.product-group-wrap:has([data-name="${name}"]) .group-edit`); await ((await group.count()) ? group : page.locator(`.product-edit-btn[data-name="${name}"]`)).click(); await sleep(200); };
  const add = async (name, price) => { await openNew(); await page.fill('#editName', name); await page.fill('#editPrice', String(price)); await save(); };

  await add('Mug', 40000);

  // A new group in one page: switch on, name it, three variants.
  await openNew();
  const hiddenOff = await page.evaluate(() => [document.getElementById('groupNameField').hidden, document.getElementById('variantsField').hidden, document.getElementById('productFields').hidden].join());
  await page.click('label[for="editGroupToggle"]');
  const startRows = (await rows()).length;
  await page.fill('#editGroup', 'Poster');
  await fillRow(0, 'A3', 30000, 10000);
  await fillRow(1, 'A4', 25000);
  await fillRow(2, 'A5', 20000);
  const preview = await page.textContent('#editPreviewName');
  await save();
  const [a3, a4, a5] = [await product('Poster A3'), await product('Poster A4'), await product('Poster A5')];
  check(`${at} the switch starts off (normal product), on shows group name + 2 empty variant rows; the preview shows the group`, hiddenOff === 'true,true,false' && startRows === 2 && preview === 'Poster', { hiddenOff, startRows, preview });
  check(`${at} one save makes three variants in group Poster with its colour, price and cost`, [a3, a4, a5].every((p) => p?.group === 'Poster' && p.color === a3.color) && a3.price === 30000 && a3.cost === 10000 && a5.price === 20000, { a3, a4, a5 });

  const beforeDrag = await page.evaluate(() => [localStorage.cntrProducts, localStorage.cntrProductHistory]);
  // Hold a variant card (on its picture) and drag it below the last: Save keeps that order.
  await openFromProducts('Poster A3');
  const order = () => page.$$eval('#editVariants .variant-row > input', (inputs) => inputs.map((input) => input.value).join());
  const from = await page.locator('#editVariants .variant-row').first().locator('.variant-picture-add').boundingBox();
  const last = await page.locator('#editVariants .variant-row').last().boundingBox();
  await page.mouse.move(from.x + 10, from.y + 10);
  await page.mouse.down();
  await sleep(500);
  await page.mouse.move(from.x + 10, Math.min(last.y + last.height - 4, 880), { steps: 8 });
  await sleep(600);
  await page.mouse.up();
  await sleep(200);
  const dragged = await order();
  await save();
  const savedOrder = (await stored('cntrProducts')).filter((p) => p.group === 'Poster').map((p) => p.name).join();
  check(`${at} a held variant card drags to a new place, and Save keeps it`, dragged === 'A4,A5,A3' && savedOrder === 'Poster A4,Poster A5,Poster A3', { dragged, savedOrder });
  // Back to the made order for the checks below.
  await page.evaluate(([products, history]) => { localStorage.cntrProducts = products; localStorage.cntrProductHistory = history; }, beforeDrag);
  await page.reload();
  await sleep(900);

  // Sell: one tile for the group, its name once; its halves open the variant sheet.
  await page.click('.tabbar .tab[data-tab="salesScreen"]');
  const tile = await page.evaluate(() => {
    const group = document.querySelector('.tile-group');
    return { name: group?.querySelector('.product-name')?.textContent, sub: group?.querySelector('.tile-meta .product-price')?.textContent, halves: group?.querySelectorAll('.pay-add').length, tiles: document.querySelectorAll('.tile').length };
  });
  check(`${at} Sell shows the group as one tile: name, variant count, one half per payment`, tile.name === 'Poster' && tile.sub.startsWith('3') && tile.halves === 2 && tile.tiles === 2, tile);

  if (width === 412) {
    // The group exists to save space: no taller than a single product's tile.
    const compact = async () => { await page.click('#sellMenuBtn'); await page.click('label[for="compactTilesToggle"]'); await page.keyboard.press('Escape'); await sleep(150); };
    const size = () => page.evaluate(() => ({
      height: document.querySelector('.tile-group').getBoundingClientRect().height,
      single: document.querySelector('.tile[data-product="Mug"]').getBoundingClientRect().height,
      small: [...document.querySelectorAll('.tile-group .pay-add')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length,
    }));
    const normal = await size();
    await compact();
    const tight = await size();
    await compact();
    check(`${at} a 3-variant group is as short as a single tile (both layouts), every sell button at least 44px`, normal.height <= normal.single + 1 && tight.height <= tight.single + 1 && !normal.small && !tight.small, { normal, tight });
  }

  // Selling and undoing through the sheet.
  const open = () => page.evaluate(() => document.querySelector('#variantOverlay').classList.contains('open'));
  const half = async (payment) => { await page.click(`.tile-group .pay-add[data-payment="${payment}"]`); await sleep(300); };
  const minus = async (payment) => { await page.click(`.tile-group .pay-undo[data-payment="${payment}"]`); await sleep(300); };
  check('a group tile has the variants icon', (await page.locator('.tile-group .tile-gacha').count()) > 0);
  const card = async (v) => { await page.click(`.variant-card[data-variant="${v}"]`); await sleep(300); };
  const cards = () => page.evaluate(() => [...document.querySelectorAll('.variant-card')].map((c) => `${c.querySelector('strong').textContent}${c.disabled ? '-' : ''}`).join());
  const count = (payment) => page.textContent(`.tile-group [data-counter-for="${payment}"]`);
  await half('Cash');
  const sheet = { open: await open(), title: await page.textContent('#variantTitle'), cards: await cards() };
  await page.click('#variantCloseBtn');
  await sleep(300);
  check(`${at} a half opens the variant sheet (every variant); closing it sells nothing`, sheet.open && sheet.title === 'Poster · Cash' && sheet.cards === 'A3,A4,A5' && !(await open()) && (await stored('cntrSales')).length === 0, sheet);
  for (let i = 0; i < 2; i++) { await half('Cash'); await card('Poster A4'); }
  let sales = await stored('cntrSales');
  check(`${at} tapping a variant in the sheet sells that variant (by name and id) and closes it`, !(await open()) && sales.length === 2 && sales.every((s) => s.product === 'Poster A4' && s.productId === a4.id && s.price === 25000) && (await count('Cash')) === '2' && (await count('QRIS')) === '0', { sales, cash: await count('Cash') });
  await minus('Cash');
  sales = await stored('cntrSales');
  check(`${at} undo with one variant sold takes it back at once, no sheet`, !(await open()) && sales.length === 1 && (await count('Cash')) === '1', { sales: sales.length });
  await half('Cash');
  await card('Poster A3');
  await minus('Cash');
  sales = await stored('cntrSales');
  check(`${at} undo with two variants sold takes back the latest at once, no sheet`, !(await open()) && sales.length === 1 && sales[0].product === 'Poster A4' && (await count('Cash')) === '1', { sales });

  // Editing any variant opens the whole group; remove a row, add one, rename the group, change payments: ids and sales follow.
  await openFromProducts('Poster A4');
  const opened = { on: await page.isChecked('#editGroupToggle'), group: await page.inputValue('#editGroup'), rows: (await rows()).join() };
  check(`${at} editing a variant opens the whole group, switch on, every variant listed`, opened.on && opened.group === 'Poster' && opened.rows === 'A3|30.000|10.000,A4|25.000|,A5|20.000|', opened);
  // A saved variant's remove, from the keyboard (a click with no press), asks first, naming it; Cancel keeps the row.
  await removeRow('A5');
  await sleep(250);
  const removeAsk = await page.textContent('#confirmModalMessage');
  await page.click('#confirmModalCancelBtn');
  await sleep(250);
  const keptRows = (await rows()).length;
  await removeRow('A5');
  await page.click('#confirmModalConfirmBtn');
  await sleep(250);
  await fillRow(2, 'A2', 35000);
  await page.fill('#editGroup', 'Print');
  await page.click('#editPayments .payment-option[data-method="Transfer"]');
  // Back with changed rows asks first; Keep editing stays.
  await page.click('#closeEditBtn');
  await sleep(250);
  const backAsk = { title: await page.textContent('#confirmModalTitle'), keep: await page.textContent('#confirmModalCancelBtn') };
  await page.click('#confirmModalCancelBtn');
  await sleep(250);
  const kept = { screen: await screen(), a5: !!(await product('Poster A5')), rows: (await rows()).length, keptRows };
  check(`${at} Back after changing rows asks Keep editing / Discard; Keep editing stays`, backAsk.title === 'Discard changes?' && backAsk.keep === 'Keep editing' && kept.screen === 'productEditScreen', backAsk);
  check(`${at} removing a saved variant from the keyboard asks first, naming it; Cancel keeps the row; nothing saves before Save`, removeAsk === "Saving deletes 'Poster A5'. Their sales stay in your reports." && kept.a5 && kept.keptRows === 3 && kept.rows === 3, { removeAsk, kept });
  // The hold (or that dialog) was the confirmation: Save asks nothing more.
  await save();
  const list = await stored('cntrProducts');
  const history = await stored('cntrProductHistory');
  const [p3, p4, p2] = ['Print A3', 'Print A4', 'Print A2'].map((n) => list.find((p) => p.name === n));
  sales = await stored('cntrSales');
  check(`${at} renaming the group renames every variant, keeping ids; payments reach all`, p3?.id === a3.id && p4?.id === a4.id && p2 && ![a3.id, a4.id, a5.id].includes(p2.id) && [p3, p4, p2].every((p) => p.group === 'Print' && p.payments.includes('Transfer')), { p3, p4, p2 });
  check(`${at} a removed row is gone like Delete; the variant's sales follow its rename`, !list.some((p) => p.id === a5.id) && !history.some((p) => p.id === a5.id) && sales.length === 1 && sales[0].product === 'Print A4', { names: list.map((p) => p.name), sales });

  // Refused, with nothing saved: a group name another group has (any case), two rows with one name, a name a product has, no group name.
  const before = await names();
  const refusals = [];
  const marked = [];
  for (const [group, variants] of [['print', ['B1']], ['Cups', ['X', 'x']], ['Mug', ['']], ['', ['A']]]) {
    await openNew();
    await page.click('label[for="editGroupToggle"]');
    await page.fill('#editGroup', group);
    for (const [i, v] of variants.entries()) await fillRow(i, v, 1000);
    await save();
    refusals.push(`${await screen()}:${await toast()}`);
    marked.push(await page.evaluate(() => { const f = document.activeElement; return `${f.id || f.value}:${f.getAttribute('aria-invalid')}`; }));
    await page.click('#closeEditBtn');
    await sleep(250);
    await page.click('#confirmModalConfirmBtn'); // Discard
    await sleep(250);
  }
  check(`${at} a clashing group, a duplicate variant, a taken name or no group name is refused with a toast`, (await names()) === before && refusals.join('|') === "productEditScreen:A group named 'print' already exists|productEditScreen:Two variants are named 'Cups x'|productEditScreen:A product named 'Mug' already exists|productEditScreen:Give the group a name", refusals);
  check(`${at} a refusal focuses the field at fault (group name, or the clashing variant) and marks it invalid`, marked.join('|') === 'editGroup:true|x:true|:true|editGroup:true', marked);

  // Switching on for a normal product: it becomes the first variant, its real name unchanged.
  await add('Pin', 5000);
  const pin = await product('Pin');
  await openFromProducts('Pin');
  await page.click('label[for="editGroupToggle"]');
  const switched = { group: await page.inputValue('#editGroup'), rows: (await rows()).join() };
  await fillRow(1, 'Big', 8000);
  await save();
  check(`${at} switching a product to a group keeps it as the first variant (same name and id)`, switched.group === 'Pin' && switched.rows === '|5.000|,||' && (await product('Pin'))?.id === pin.id && (await product('Pin'))?.group === 'Pin' && (await product('Pin Big'))?.group === 'Pin', switched);

  // Switching off: refused with two variants; with one left it is a normal product again, keeping its full name and id.
  await openFromProducts('Pin Big');
  await page.click('label[for="editGroupToggle"]');
  const refused = { on: await page.isChecked('#editGroupToggle'), toast: await toast() };
  await removeRow('Pin');
  await sleep(250);
  const offAsk = await page.textContent('#confirmModalMessage');
  await page.click('#confirmModalConfirmBtn');
  await sleep(250);
  await page.click('label[for="editGroupToggle"]');
  const off = { on: await page.isChecked('#editGroupToggle'), name: await page.inputValue('#editName'), price: await page.inputValue('#editPrice') };
  const bigId = (await product('Pin Big')).id;
  await save();
  const big = await product('Pin Big');
  check(`${at} Group can't be switched off with two variants`, refused.on && refused.toast === 'Remove variants until one is left, then turn Group off', refused);
  check(`${at} with one variant left, switching off makes it a normal product with its full name; the removed one goes`, !off.on && off.name === 'Pin Big' && off.price === 'Rp 8.000' && big?.id === bigId && !big.group && !(await product('Pin')) && offAsk.includes("'Pin'"), { off, big, offAsk, names: await names() });

  if (width === 412) {
    // Sort by best sellers counts a group's variants together: Mug 2, Print 1 + 2 = 3.
    await page.click('.tabbar .tab[data-tab="salesScreen"]');
    for (let i = 0; i < 2; i++) await page.click('.tile[data-product="Mug"] [data-payment="Cash"][data-action="plus"]');
    for (const v of ['Print A3', 'Print A2']) {
      await page.click('.tile-group .pay-add[data-payment="QRIS"]');
      await page.click(`.variant-card[data-variant="${v}"]`);
      await sleep(300);
    }
    await page.click('#sellMenuBtn');
    await page.click('label[for="autoSortToggle"]');
    await page.keyboard.press('Escape');
    check(`${at} Sort by best sellers sorts a group by its total units`, (await tiles())[0] === 'Print', await tiles());
    await page.click('#sellMenuBtn');
    await page.click('label[for="autoSortToggle"]');
    await page.keyboard.press('Escape');
    // Drag: hold the group's tile and move it above Mug; it moves whole.
    const salesBefore = (await stored('cntrSales')).length;
    const box = (s) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, s);
    const [grab, groupMid, mugMid] = [await box('.tile-group .product-name'), await box('.tile-group'), await box('.tile[data-product="Mug"]')];
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await sleep(550);
    const toY = grab.y + mugMid.y - groupMid.y - 20;
    for (let i = 1; i <= 10; i++) await page.mouse.move(grab.x, grab.y + ((toY - grab.y) * i) / 10);
    await page.mouse.up();
    await sleep(300);
    const order = await names();
    check(`${at} dragging the group tile moves all its variants together, without selling`, (await tiles())[0] === 'Print' && order === 'Print A3,Print A4,Print A2,Mug,Pin Big' && (await stored('cntrSales')).length === salesBefore, { tiles: await tiles(), order });
    // Compact tiles: every button of the group tile stays inside it.
    await page.click('#sellMenuBtn');
    await page.click('label[for="compactTilesToggle"]');
    await page.keyboard.press('Escape');
    const fit = await page.evaluate(() => {
      const t = document.querySelector('.tile-group').getBoundingClientRect();
      const all = [...document.querySelectorAll('.tile-group button, .tile-group .product-name')];
      return { n: all.length, out: all.filter((n) => { const r = n.getBoundingClientRect(); return r.left < t.left - 1 || r.right > t.right + 1; }).length };
    });
    check(`${at} compact tiles: the group's name and buttons are all inside the tile`, fit.n > 0 && !fit.out, fit);
    await page.click('#sellMenuBtn');
    await page.click('label[for="compactTilesToggle"]');
    await page.keyboard.press('Escape');
  }

  // Products tab: the variants sit together under the group's name.
  await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
  const listed = await page.evaluate(() => [...document.querySelectorAll('#productHistoryList .product-group')].map((g) => `${g.querySelector('.product-group-name strong').textContent}:${[...g.querySelectorAll('.list-title')].map((n) => n.textContent).join('+')}`));
  check(`${at} Products lists a group's variants under its name`, listed.join() === 'Print:A3+A4+A2', listed);

  // Expense sheet: ticking the group ticks all its variants; the expense links to each.
  await page.click('.tabbar .tab[data-tab="eventScreen"]');
  await page.click('#openAddExpenseBtn');
  await page.click('label[for="expenseProductsToggle"]');
  const foldedFirst = await page.evaluate(() => { const g = document.querySelector('#expenseProducts .check-group'); return g.querySelector('.check-variants').hidden && g.querySelector('.check-fold').getAttribute('aria-expanded') === 'false'; });
  await page.click('#expenseProducts .check-group .check-fold');
  const shown = await page.evaluate(() => [...document.querySelectorAll('#expenseProducts .check-variants .check-row')].filter((r) => r.offsetParent).length);
  await page.click('#expenseProducts .check-group .check-row:has(.check-all)');
  await page.fill('#eventCostName', 'Print run');
  await page.fill('#eventCostAmount', '100000');
  await page.click('#addCostBtn');
  await sleep(200);
  const linked = (await stored('cntrEventCosts'))[0]?.productIds ?? [];
  check(`${at} the expense picker's groups start folded; the arrow shows their variants`, foldedFirst && shown === 3, { foldedFirst, shown });
  check(`${at} the expense picker's group row picks all its variants`, linked.length === 3 && [a3.id, a4.id, p2.id].every((id) => linked.includes(id)), linked);

  if (width === 412) {
    // A long, free variant: the editor's rows and preview stay inside the page; Products says Free.
    await openFromProducts('Print A3');
    await fillRow(3, 'Glossy Laminated Extra Large', 0);
    await sleep(200);
    const wide = await page.evaluate(() => [document.documentElement, document.querySelector('.content')].some((e) => e.scrollWidth > innerWidth));
    const targets = await page.evaluate(() => [...document.querySelectorAll('.variant-remove, #addVariantBtn')].every((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && parseFloat(getComputedStyle(b).borderTopLeftRadius) > 0; }));
    check(`${at} the group editor has no sideways scroll; remove and add buttons are 44px and rounded`, !wide && targets, { wide, targets });
    await save();
    // Undo (26px) and edit (32px) reach 44px with their ::after, but where they meet a sell button, the sell button wins.
    await page.click('.tabbar .tab[data-tab="salesScreen"]');
    await sleep(200);
    const hits = await page.evaluate(() => {
      const row = document.querySelector('.tile-group');
      const undo = row.querySelector('.pay-undo:not(:disabled)');
      const [edit, sell] = [row.querySelector('.tile-edit'), undo.closest('.pay').querySelector('.pay-add')];
      const [u, e, a] = [undo, edit, sell].map((n) => n.getBoundingClientRect());
      const at = (x, y, n) => !!document.elementFromPoint(x, y)?.closest('button') && document.elementFromPoint(x, y).closest('button') === n;
      return { undo: at(u.left - 8, u.top + u.height / 2, undo) && at(u.left + u.width / 2, u.top - 8, undo), edit: at(e.left - 5, e.top + e.height / 2, edit) && at(e.left + e.width / 2, e.bottom + 5, edit), sellWins: at(a.left + a.width / 2, a.top + 1, sell) };
    });
    check(`${at} undo and edit have 44px hit areas; the sell button wins where they meet`, hits.undo && hits.edit && hits.sellWins, hits);
    await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
    await sleep(300);
    const free = await page.evaluate(() => [...document.querySelectorAll('.product-item')].find((r) => r.querySelector('.list-title').textContent === 'Glossy Laminated Extra Large')?.querySelector('.product-item-sub').textContent);
    check(`${at} Products shows a free product as Free, not "Rp 0"`, free === 'Free', free);
  }

  // Delete on a group: from the keyboard it asks (Cancel keeps it); a tap does nothing; held ~700ms it removes every variant; their sales stay.
  await openFromProducts('Print A3');
  await page.focus('#removeProductBtn');
  await page.keyboard.press('Enter');
  const asked = { title: await page.textContent('#confirmModalTitle'), text: await page.textContent('#confirmModalMessage'), label: await page.getAttribute('#removeProductBtn', 'aria-label') };
  await page.click('#confirmModalCancelBtn'); await sleep(300);
  await page.locator('#removeProductBtn').scrollIntoViewIfNeeded(); // Delete sits under Save, below a long group form
  const box = await page.locator('#removeProductBtn').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await sleep(250); await page.mouse.up(); await sleep(150);
  const afterTap = await names();
  await page.mouse.down(); await sleep(900); await page.mouse.up(); await sleep(250);
  const left = await names();
  check(`${at} group Delete: Enter asks "Delete group?" (Cancel keeps it), a tap keeps it, holding removes all its variants and keeps their sales`, asked.title === 'Delete group?' && asked.text.startsWith("Delete the group 'Print'") && asked.label === 'Hold to delete group' && afterTap.includes('Print A3') && left === 'Mug,Pin Big' && (await stored('cntrSales')).some((s) => s.product === 'Print A4'), { asked, afterTap, left });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(`${at} no sideways scroll`, !overflow);
  await page.close();
}

// Seeded: a long variant name at 360px.
{
  const at = '360px:';
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  const p = (id, name, price, group) => ({ id, name, price, cost: 0, color: '#f76495', payments: ['Cash', 'QRIS'], group });
  await page.evaluate((products) => {
    localStorage.setItem('cntrProducts', JSON.stringify(products));
    localStorage.setItem('cntrSettings', JSON.stringify({ language: 'en', theme: 'dark' }));
  }, [p('a', 'Fanservice Pangku', 75000, 'Fanservice'), p('b', 'Fanservice Hug with a signed polaroid set', 75000, 'Fanservice'), p('c', 'Fanservice Freebie', 0, 'Fanservice')]);
  await page.reload();
  await sleep(900);
  const outside = () => page.evaluate(() => {
    const box = (n) => n.getBoundingClientRect();
    const out = (parent, selector) => [...document.querySelectorAll(selector)].filter((n) => box(n).left < box(parent).left - 1 || box(n).right > box(parent).right + 1 ).length;
    const sheet = document.querySelector('#variantOverlay .sheet');
    return { tile: out(document.querySelector('.tile-group'), '.tile-group button, .tile-group .product-name'), sheet: out(sheet, '.variant-card, .variant-card strong'), clipped: [...document.querySelectorAll('.variant-card strong')].filter((n) => n.scrollWidth > n.clientWidth + 1).length, cards: document.querySelectorAll('.variant-card').length, wide: document.documentElement.scrollWidth > innerWidth };
  });
  const compact = async () => { await page.click('#sellMenuBtn'); await page.click('label[for="compactTilesToggle"]'); await page.keyboard.press('Escape'); await sleep(150); };
  const inSheet = async () => {
    await page.click('.tile-group .pay-add[data-payment="Cash"]');
    await sleep(400);
    const result = await outside();
    await page.click('#variantCloseBtn');
    await sleep(300);
    return result;
  };
  const fits = (r) => r.cards === 3 && !r.tile && !r.sheet && !r.clipped && !r.wide; // the free variant has no half of its own: it is picked here
  const normalOut = await inSheet();
  await compact();
  const compactOut = await inSheet();
  await compact();
  check(`${at} a long variant name stays inside the tile and the sheet's cards, both layouts`, fits(normalOut) && fits(compactOut), { normalOut, compactOut });

  // A Free variant picked from the Cash sheet is a Free sale, with its own half to take it back.
  const freeName = await page.evaluate(() => JSON.parse(localStorage.cntrProducts).find((p) => p.group && p.price === 0).name);
  await page.click('.tile-group .pay-add[data-payment="Cash"]');
  await page.click(`.variant-card[data-variant="${freeName}"]`);
  await sleep(300);
  const free = await page.evaluate(() => ({ payment: JSON.parse(localStorage.cntrSales).at(-1).payment, half: !!document.querySelector('.tile-group .pay[data-payment="Free"].is-sold') }));
  await page.click('.tile-group .pay-undo[data-payment="Free"]');
  await sleep(300);
  check(`${at} a Free variant sells as Free and its half takes it back`, free.payment === 'Free' && free.half && !(await page.locator('.tile-group .pay[data-payment="Free"]').count()), free);

  // TRANSFER / E-WALLET show in full on a group tile, both layouts.
  const q = (id, name) => ({ id, name, price: 15000, cost: 0, color: '#1b2a4a', payments: ['Transfer', 'E-wallet'], group: 'Print' });
  await page.evaluate((products) => localStorage.setItem('cntrProducts', JSON.stringify(products)), [q('t1', 'Print A3'), q('t2', 'Print A4')]);
  await page.reload();
  await sleep(900);
  const cut = () => page.evaluate(() => [...document.querySelectorAll('.tile-group .pay-name')].filter((n) => n.offsetParent && n.scrollWidth > n.clientWidth).map((n) => n.textContent));
  const cutNormal = await cut();
  await compact();
  const cutCompact = await cut();
  await compact();
  const icons = await page.evaluate(() => [...document.querySelectorAll('.tile-group .pay-label .icon')].filter((n) => n.getBoundingClientRect().width > 0).length);
  check(`${at} Transfer and E-wallet labels are never cut and keep their icons, both layouts`, !cutNormal.length && !cutCompact.length && icons === 2, { cutNormal, cutCompact, icons });

  // The editor's variant rows hold a 7-digit price whole.
  await page.evaluate((products) => localStorage.setItem('cntrProducts', JSON.stringify(products)), [{ ...q('t1', 'Print A3'), price: 1500000, cost: 900000 }]);
  await page.reload();
  await sleep(900);
  await page.click('.tile-group .tile-edit');
  await sleep(300);
  const price = await page.evaluate(() => { const i = document.querySelectorAll('#editVariants input')[1]; return { value: i.value, sw: i.scrollWidth, cw: i.clientWidth }; });
  check(`${at} a 1.500.000 price fits its variant input`, price.value === '1.500.000' && price.sw <= price.cw, price);
  await page.close();
}

// Compact on a 360px phone: a 16-character group name shows whole; sold halves are marked, unsold ones not.
{
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(URL);
  const g = (id, name) => ({ id, name: `Fanservice Booth ${name}`, price: 25000, cost: 0, color: '#f76495', payments: ['Cash', 'QRIS'], group: 'Fanservice Booth' });
  await page.evaluate((products) => {
    localStorage.clear();
    localStorage.setItem('cntrProducts', JSON.stringify(products));
    localStorage.setItem('cntrSettings', JSON.stringify({ compactTiles: true, theme: 'dark', language: 'en' }));
  }, [g('f1', 'Hug'), g('f2', 'Pat'), g('f3', 'Hug or Slap')]);
  await page.reload();
  await sleep(900);
  await page.click('.tabbar .tab[data-tab="salesScreen"]');
  await page.click('.tile-group .pay-add[data-payment="QRIS"]');
  await sleep(400);
  const targets = await page.evaluate(() => [...document.querySelectorAll('.variant-card')].map((c) => { const r = c.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= innerWidth; }));
  check('360px compact: every variant card in the sheet is at least 44px and on screen', targets.length === 3 && targets.every(Boolean), targets);
  await page.click('.variant-card[data-variant="Fanservice Booth Pat"]');
  await sleep(300);
  const view = await page.evaluate(() => {
    const name = document.querySelector('.tile-group .product-name');
    const buttons = [...document.querySelectorAll('.tile-group .pay-add, .tile-group .pay-undo:not(:disabled)')].map((b) => { const r = b.getBoundingClientRect(); const a = getComputedStyle(b, '::after'); return b.classList.contains('pay-add') ? r.height : r.height - 2 * parseFloat(a.top); });
    return { text: name.textContent, whole: name.scrollWidth <= name.clientWidth, minTarget: Math.min(...buttons), sold: [...document.querySelectorAll('.tile-group .pay.is-sold')].map((p) => p.dataset.payment).join() };
  });
  check('360px compact: a 16-character group name is not cut, every sell and undo target at least 44px, only the sold half is marked', view.text === 'Fanservice Booth' && view.whole && view.minTarget >= 44 && view.sold === 'QRIS', view);
  await page.close();
}

check('no page errors', !errors.length, errors);
await browser.close();
done();

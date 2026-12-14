// Layout and accessibility on every tab: no text cut off or page overflow, 44px tap targets, labelled controls,
// text contrast (including names on product tiles), and 4 tiles visible on the owner's 412x892 phone.
import { URL, checks, launch, sleep, SAMPLE_PRODUCTS } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const TABS = ['salesScreen', 'eventScreen', 'historyScreen', 'settingsScreen'];

function scan() {
  const LONG_METHOD_LABEL = ":is([data-payment='Transfer'], [data-payment='E-wallet']) .pay-label .pay-name, .tile-group-pays .pay-label:is([data-payment='Transfer'], [data-payment='E-wallet']) .pay-name";
  const visible = (e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden';
  const name = (e) => `${e.id ? '#' + e.id : ''}.${String(e.className).split(' ')[0]}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''}`;
  const out = { overflow: [], small: [], unlabeled: [], contrast: [], type: [] };
  for (const e of document.querySelectorAll('.screen.active *')) {
    if (visible(e) && !e.children.length && e.textContent.trim() && (e.getBoundingClientRect().right > innerWidth - 8 || e.scrollWidth > e.clientWidth + 1)) out.overflow.push(`${name(e)} "${e.textContent.trim().slice(0, 30)}"`);
    // Plus Jakarta Sans: content area 1.26em, descent 0.222em, g and y reach about 0.2em under the baseline.
    const style = getComputedStyle(e);
    if (visible(e) && !e.children.length && /[gjpqy]/.test(e.textContent) && style.overflowY !== 'visible' && (parseFloat(style.lineHeight) / 2 + parseFloat(style.paddingBottom)) / parseFloat(style.fontSize) < 0.608) out.overflow.push(`${name(e)} cuts its descenders "${e.textContent.trim().slice(0, 30)}"`);
    if (visible(e) && e.getBoundingClientRect().right > innerWidth + 0.5) out.overflow.push(`${name(e)} sticks out of the screen (right ${Math.round(e.getBoundingClientRect().right)}px)`);
  }
  for (const e of document.querySelectorAll('button, a, input, select, [role=switch], [role=button]')) {
    if (!visible(e) || e.type === 'checkbox' || e.type === 'file') continue;
    const r = e.getBoundingClientRect();
    const after = getComputedStyle(e, '::after');
    const grow = after.content !== 'none' && after.position === 'absolute' ? -parseFloat(after.top) || 0 : 0;
    // 0.5px slack: entrance animations can report e.g. 43.99px for an exact 44px target
    if (Math.min(r.width, r.height) + 2 * grow < 43.5) out.small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.[0]?.textContent.trim() || e.title)) out.unlabeled.push(name(e));
  }
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const background = (e) => { if (e.matches('.view-switch-btn[aria-pressed="true"]')) return rgb(getComputedStyle(e.parentElement, '::before').backgroundColor).slice(0, 3); /* its pill is the parent's ::before */ if (e.closest('.tabbar .tab.active')) return rgb(getComputedStyle(document.querySelector('.tabbar'), '::before').backgroundColor).slice(0, 3); /* the tab pill covers icon and label */ for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] > 0.9) return c.slice(0, 3); } return [30, 30, 30]; };
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(e);
    if (parseFloat(s.opacity) < 1 || e.closest('[disabled], .is-inactive, [aria-hidden=true]')) continue;
    const fg = rgb(s.color);
    if (fg[3] !== undefined && fg[3] < 1) continue;
    const [hi, lo] = [lum(fg), lum(background(e))].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
    // Text on product tiles: the owner keeps white down to 2.6:1 (see needsDarkText); everywhere else WCAG AA.
    if (ratio < (e.closest('.tile') ? 2.6 : large ? 3 : 4.5)) out.contrast.push(`${name(e)} "${e.textContent.trim().slice(0, 18)}" ${ratio.toFixed(2)}`);
  }
  // Type scale (--fs-xs..xl in style.css); the revenue figures are fluid (they shrink long amounts to fit) and the counter is 24px on small phones.
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.closest('.hero-figure')) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    // Exceptions (docs/DESIGN.md → Exceptions): the counter is 24px on small phones; TRANSFER / E-WALLET labels are 10px.
    const exception = (size === 24 && e.matches('.payment-value') && innerWidth <= 360) || (size === 10 && e.matches(LONG_METHOD_LABEL));
    if (![12, 14, 16, 20, 26].includes(size) && !exception) out.type.push(`${name(e)} ${size}px off the type scale`);
    // Two weights: regular (500) and bold (700).
    const weight = getComputedStyle(e).fontWeight;
    if (weight !== '500' && weight !== '700') out.type.push(`${name(e)} weight ${weight}`);
  }
  return out;
}

// Every screen in both themes, and in Bahasa Indonesia (longer words), 0.1.
for (const [theme, language] of [['dark', 'en'], ['light', 'en'], ['dark', 'id']]) for (const [width, height] of [[320, 700], [360, 800], [412, 892], [892, 412]]) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
  await page.goto(URL);
  await page.evaluate(([p, t, l]) => {
    localStorage.clear();
    // The sample products plus a one-method product, so the single full-width button and a new method colour are scanned too.
    localStorage.cntrProducts = JSON.stringify([...JSON.parse(p).slice(0, 3), { name: 'Pin', price: 5000, cost: 1000, color: '#5f6d77', payments: ['E-wallet'] }, ...JSON.parse(p).slice(3)]);
    localStorage.cntrEventCosts = JSON.stringify([{ id: 'a', name: 'Booth rental', amount: 125500000 }]);
    localStorage.cntrSettings = JSON.stringify({ theme: t, language: l });
  }, [SAMPLE_PRODUCTS, theme, language]);
  await page.reload();
  await sleep(600);
  const applied = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor }));
  check(`${width}x${height} ${theme}${language === 'id' ? ' id' : ''}: the theme is applied`, applied.theme === theme && applied.bg === (theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(30, 30, 30)'), applied);
  const sellSome = async () => { await page.click('.tabbar .tab[data-tab="salesScreen"]'); for (let i = 0; i < 6; i++) await page.click('.tile .pay-add'); };
  const confirm = async () => { await page.click('#confirmModalConfirmBtn'); await sleep(300); };
  const assess = async (label) => {
    await sleep(450);
    const r = await page.evaluate(scan);
    const wider = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const problems = [...r.overflow, ...r.small, ...r.unlabeled, ...r.contrast, ...r.type];
    check(`${width}x${height} ${theme}${language === 'id' ? ' id' : ''} ${label}: no overflow, tap targets >= 44px, labels, contrast, type scale and weights`, !wider && !problems.length, problems.join(' | ') || '');
  };
  // Two days of sales with a long expense, so the day cards show.
  await sellSome();
  await page.click('.tabbar .tab[data-tab="eventScreen"]');
  await page.click('#endDayBtn'); await confirm();
  await sellSome();
  for (const tab of TABS) {
    await page.click(`.tabbar .tab[data-tab="${tab}"]`);
    await assess(tab);
  }
  await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
  await assess('Products');
  if (width === 412) {
    await page.click('.tabbar .tab[data-tab="salesScreen"]');
    await sleep(300);
    const fit = await page.evaluate(() => {
      const nav = document.querySelector('.tabbar').getBoundingClientRect().top;
      return { tiles: [...document.querySelectorAll('.tile')].filter((t) => t.getBoundingClientRect().bottom <= nav).length, sell: parseFloat(getComputedStyle(document.querySelector('.hero .hero-figure')).fontSize) };
    });
    await page.click('.tabbar .tab[data-tab="eventScreen"]');
    await sleep(300);
    // The report figure's normal size: a long amount (here a big deficit) is allowed to shrink it to fit.
    const report = await page.evaluate(() => {
      const figure = [...document.querySelectorAll('.report-hero .hero-figure')].find((e) => e.offsetParent);
      const probe = figure.cloneNode();
      probe.textContent = 'Rp 1';
      probe.style.setProperty('--chars', '4');
      figure.after(probe);
      const size = parseFloat(getComputedStyle(probe).fontSize);
      probe.remove();
      return size;
    });
    check(`412x892 ${theme}${language === 'id' ? ' id' : ''}: 4 tiles fit above the tab bar`, fit.tiles >= 4, `${fit.tiles} tiles`);
    // Owner's choice: white stays down to 2.6:1 (pink, green, orange); dark only on lighter colours (beige, yellow).
    const dark = await page.evaluate(() => [...document.querySelectorAll('.tile.on-light')].map((t) => t.dataset.product).join());
    check('dark tile text only where white is below 2.6:1', dark === 'Photocard,Keychain', dark);
    check('Sell revenue figure is 3/4 of the report figure', Math.abs(fit.sell / report - 0.75) < 0.01, `${fit.sell}px vs ${report}px`);
  }
  // End the event, then the History list, the past event and its edit mode.
  await page.click('.tabbar .tab[data-tab="eventScreen"]');
  await page.click('#endEventBtn');
  await page.fill('#saveModalInput', 'A very long convention name that goes on and on, Day 1 and 2');
  await page.click('#saveModalSaveBtn'); await confirm();
  await page.click('.tabbar .tab[data-tab="historyScreen"]');
  await assess('History with a past event');
  await page.click('#pastEventList .event-row');
  await assess('past event view');
  await page.click('#pastEventEditBtn');
  await assess('past event edit mode');
  await page.click('#pastEventCancelBtn');
  await page.close();
}

// Wide screens: Sell gets 2 columns on a phone in landscape or a tablet in portrait, 3 on a big tablet; other pages stay a centred column.
// From 720px the 88px nav rail takes the left, so columns count from the content: 2 from 808px wide, 3 from 1040px; the list pages are up to 1040px wide.
for (const [width, height, columns] of [[412, 892, 1], [915, 412, 2], [800, 1280, 1], [900, 1280, 2], [1280, 800, 3]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(URL);
  await page.evaluate((p) => { localStorage.clear(); localStorage.cntrProducts = p; }, SAMPLE_PRODUCTS);
  await page.reload();
  await sleep(600);
  const cols = await page.evaluate(() => getComputedStyle(document.getElementById('grid')).gridTemplateColumns.split(' ').length);
  check(`${width}x${height}: Sell shows ${columns} tile column(s)`, cols === columns, `${cols}`);
  await page.click('.tabbar .tab[data-tab="settingsScreen"]');
  const box = await page.evaluate(() => document.querySelector('#settingsScreen .page').getBoundingClientRect().toJSON());
  const rail = width >= 720 ? 88 : 0;
  check(`${width}x${height}: Settings is at most ${width >= 720 ? 1040 : 640}px wide and centred in the content (right of the ${rail}px rail)`, box.width <= (width >= 720 ? 1040 : 640) && Math.abs(box.left - rail - (width - box.right)) < 1, box);
  await page.close();
}

// Long method names (TRANSFER, E-WALLET) breathe in every tile mode: >= 8px clear to the cell's edges (a compact group's header label:
// to its column's), never cut, and clear of the count, + and −.
const LONG = [
  { name: 'Badge', price: 15000, cost: 3000, color: '#f76495', payments: ['Transfer', 'E-wallet'] },
  { name: 'Keychain', price: 25000, cost: 5000, color: '#1b2a4a', payments: ['E-wallet', 'Transfer'] },
  { name: 'A3', price: 30000, cost: 9000, color: '#f76495', payments: ['Transfer', 'E-wallet'], group: 'Poster' },
  { name: 'A4', price: 20000, cost: 6000, color: '#f76495', payments: ['Transfer', 'E-wallet'], group: 'Poster' },
];
for (const width of [360, 412]) for (const compact of [false, true]) {
  const page = await browser.newPage({ viewport: { width, height: 892 } });
  await page.goto(URL);
  await page.evaluate(([p, c]) => {
    localStorage.clear();
    localStorage.cntrProducts = p;
    localStorage.cntrSettings = JSON.stringify({ compactTiles: c });
    // Sold halves show their − (and a compact group's sold ring).
    localStorage.cntrSales = JSON.stringify(['Badge', 'A3'].map((product) => ({ product, price: 1, cost: 0, payment: 'Transfer', timestamp: new Date() })));
  }, [JSON.stringify(LONG), compact]);
  await page.reload();
  await sleep(600);
  const bad = await page.evaluate(() => {
    const out = [];
    for (const label of document.querySelectorAll('.pay-label')) {
      if (!label.offsetParent) continue;
      const range = document.createRange();
      range.selectNodeContents(label);
      const ink = range.getBoundingClientRect(); // the icon and the words, not the stretched grid box
      const head = label.closest('.tile-group-pays');
      const cell = head ? label.closest('.tile').querySelector('.variant').querySelectorAll('.pay-add')[[...head.querySelectorAll('.pay-label')].indexOf(label)] : label.closest('.pay-add');
      const box = cell.getBoundingClientRect();
      const name = label.textContent;
      if (ink.left - box.left < 8 || box.right - ink.right < 8) out.push(`${name}: ${Math.round(ink.left - box.left)}/${Math.round(box.right - ink.right)}px to the edges`);
      const words = label.querySelector('.pay-name');
      if (words.scrollWidth > words.clientWidth) out.push(`${name}: cut`);
      if (head) continue;
      for (const other of [cell.querySelector('.pay-count'), cell.querySelector('.pay-plus'), label.closest('.pay').querySelector('.pay-undo:not(:disabled)')]) {
        if (!other || !other.offsetParent || getComputedStyle(other).display === 'none') continue;
        const o = other.getBoundingClientRect();
        if (o.left < ink.right && o.right > ink.left && o.top < ink.bottom && o.bottom > ink.top) out.push(`${name} overlaps .${other.className}`);
      }
    }
    return out;
  });
  check(`${width}px ${compact ? 'compact' : 'default'}: TRANSFER / E-WALLET labels have >= 8px to their cell's edges and overlap nothing`, !bad.length, bad.join(' | '));
  await page.close();
}

// One page header everywhere: every tab's title row starts at the same top, is the same height, and its 26px title text sits
// at the same height (Sell's is the fixed header row, the others are in the page). Products rows stay one compact line pair.
for (const [width, height] of [[360, 640], [412, 915]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(URL);
  await page.evaluate((p) => {
    localStorage.clear();
    localStorage.cntrProducts = JSON.stringify([...JSON.parse(p), { name: 'Print A3', price: 30000, cost: 9000, color: '#f76495', group: 'Print' }, { name: 'Print A4', price: 0, cost: 0, color: '#f76495', group: 'Print' }]);
  }, SAMPLE_PRODUCTS);
  await page.reload();
  await sleep(600);
  const heads = {};
  for (const tab of ['eventScreen', 'productHistoryScreen', 'salesScreen', 'historyScreen', 'settingsScreen']) {
    await page.click(`.tabbar .tab[data-tab="${tab}"]`);
    await sleep(450);
    heads[tab] = await page.evaluate(() => {
      const row = document.querySelector('.screen.active :is(.page-header, .event-name-row)') ?? document.querySelector('.topbar-row');
      const title = row.querySelector('.event-name-text, .page-title');
      const range = document.createRange();
      range.selectNodeContents(title);
      const [r, t] = [row.getBoundingClientRect(), range.getBoundingClientRect()];
      return `${Math.round(r.top)}/${Math.round(r.height)}/${Math.round(t.top)}/${getComputedStyle(title).fontSize}`;
    });
  }
  check(`${width}x${height}: all five tabs' title rows have the same top, height, title position and size`, new Set(Object.values(heads)).size === 1 && heads.salesScreen.endsWith('/26px'), heads);
  await page.click('.tabbar .tab[data-tab="productHistoryScreen"]');
  await sleep(450);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#productHistoryList :is(.product-item, .product-group-title)')].map((n) => Math.round(n.getBoundingClientRect().height)));
  // 64px: name + one meta line; a narrow phone may wrap the payment methods to a 2nd meta line.
  check(`${width}x${height}: Products rows are 64-${width > 360 ? 72 : 88}px (a product, a variant or a group header)`, rows.length > 5 && rows.every((h) => h >= 64 && h <= (width > 360 ? 72 : 88)), rows);
  await page.close();
}

// Sliding tab pill (a ::before on .tabbar): it covers the active tab (icon and label), centred on it, on every tab and width.
for (const [width, height] of [[320, 640], [412, 892], [892, 412], [1024, 768]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(URL);
  await sleep(300);
  const offsets = [];
  const rail = width >= 720; // the nav rail: the pill travels down the rail, so it is centred on the tab in both directions
  for (const tab of ['eventScreen', 'productHistoryScreen', 'salesScreen', 'historyScreen', 'settingsScreen']) {
    await page.click(`.tabbar .tab[data-tab="${tab}"]`);
    await sleep(450);
    offsets.push(await page.evaluate(([id, rail]) => {
      const bar = document.querySelector('.tabbar');
      const pill = getComputedStyle(bar, '::before');
      const shift = new DOMMatrix(pill.transform === 'none' ? undefined : pill.transform).m41;
      const box = bar.getBoundingClientRect();
      const centre = box.left + parseFloat(pill.left) + shift + parseFloat(pill.width) / 2;
      const icon = document.querySelector(`.tabbar .tab[data-tab="${id}"]`).getBoundingClientRect();
      const across = Math.round(centre - (icon.left + icon.width / 2));
      const along = rail ? Math.round(box.top + parseFloat(pill.top) + parseFloat(pill.height) / 2 - (icon.top + icon.height / 2)) : 0;
      return Math.abs(across) > Math.abs(along) ? across : along;
    }, [tab, rail]));
  }
  check(`${width}x${height}: the tab pill is centred on the active tab on all five tabs`, offsets.every((d) => Math.abs(d) <= 1), offsets);
  await page.close();
}

// A long product name on the report ellipsizes; its revenue stays on screen at 320px (council audit, 2026-11-03).
{
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  await page.goto(URL);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.cntrProducts = JSON.stringify([{ name: 'Figure Skala 1/7 Kobo Kanaeru Pre-order Batch 2 Limited', price: 850000, cost: 0, color: '#4f6eff' }]);
  });
  await page.reload(); await sleep(600);
  await page.click('.tile [data-action="plus"][data-payment="Cash"]');
  await page.click('.tabbar .tab[data-tab="eventScreen"]'); await sleep(600);
  const right = await page.evaluate(() => Math.round(document.querySelector('#eventScreen .rank-revenue').getBoundingClientRect().right));
  check('320px: a long product name keeps its report revenue on screen', right <= 320, { right });
  await page.close();
}

await browser.close();
done();

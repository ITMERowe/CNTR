// Regressions from the 2026-12-11 audit: cents on the Sell figure, and a kept stock number in a Simple category.
import { checks, launch, sleep, URL } from './lib.mjs';

const { check, done } = checks();
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
await page.goto(URL);
await page.evaluate(() => {
  localStorage.cntrProducts = JSON.stringify([{ name: 'Pin', price: 2.5, cost: 1, color: '#5f6d77', stock: 5 }]);
  localStorage.cntrCategories = JSON.stringify([{ name: 'General', counting: 'simple', pricing: 'product', default: true }]);
  localStorage.cntrSettings = JSON.stringify({ currency: 'USD', language: 'en' });
});
await page.reload();
await page.click('.tile[data-product="Pin"] [data-payment="Cash"][data-action="plus"]');
await sleep(1500);
const figure = await page.textContent('.hero-figure');
check('the Sell figure keeps cents', figure.includes('2.5'), figure);
const tile = await page.textContent('.tile[data-product="Pin"]');
check('a Simple category shows the price, not a kept stock number', tile.includes('2.5') && !tile.includes('left'), tile);
// A picture still riding on its product (import, older data) survives a stock sale.
await page.evaluate(() => {
  localStorage.clear();
  localStorage.cntrProducts = JSON.stringify([{ id: 'p1', name: 'Pin', price: 2.5, cost: 1, color: '#5f6d77', stock: 5, image: 'data:image/jpeg;base64,AAAA' }]);
  localStorage.cntrProductHistory = localStorage.cntrProducts;
  localStorage.cntrCategories = JSON.stringify([{ name: 'General', counting: 'stock', pricing: 'product', default: true }]);
});
await page.reload();
await page.click('.tile[data-product="Pin"] [data-payment="Cash"][data-action="plus"]');
await sleep(500);
const kept = await page.evaluate(() => localStorage.cntrPictures ?? '');
check('a stock sale keeps an unfiled picture', kept.includes('base64,AAAA'), kept);
await browser.close();
done();

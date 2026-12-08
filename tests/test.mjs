import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import fs from 'fs';
const ext = '' + new URL('../extension', import.meta.url).pathname + '';
const BL = fs.readFileSync('' + new URL('bl.txt', import.meta.url).pathname + '','utf8').trim();
const ctx = await chromium.launchPersistentContext('/tmp/prof-' + Date.now(), {
  headless: true, channel: 'chromium',
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, `--host-resolver-rules=MAP *.test 127.0.0.1:8099, MAP ${BL} 127.0.0.1:8099`],
});
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const extId = sw.url().split('/')[2];
await new Promise(r => setTimeout(r, 4000));
console.log('listInfo', JSON.stringify(await sw.evaluate(() => chrome.storage.local.get('listInfo'))));
console.log('rules', await sw.evaluate(async () => (await chrome.declarativeNetRequest.getDynamicRules()).map(r => r.id + ':' + (r.condition.requestDomains||[]).length).join(',')));
const page = await ctx.newPage();
await page.goto('http://stream.test/index.html');
await page.waitForTimeout(500);
const pagesCount = () => ctx.pages().filter(p => !p.isClosed()).map(p => p.url());
async function step(name, fn, wait = 1200) {
  const before = pagesCount().length;
  await fn(); await page.waitForTimeout(wait);
  console.log(name.padEnd(28), '| tabs:', pagesCount().join('  '), '| main url:', page.url());
}
await step('1 window.open pub', () => page.click('#b1'));
await step('2 lien reel', () => page.click('#real'));
await step('3 a.click pub', () => page.click('#b3'));
await step('4 location.href pub', () => page.click('#b4'));
await step('5 overlay invisible', async () => { await page.evaluate(() => addOverlay()); await page.mouse.click(400, 400); await page.evaluate(() => document.getElementById('ov').remove()); });
await step('6 iframe top.location', () => page.frameLocator('#ifr').locator('#play').click(), 2500);
await step('7 meme site', () => page.click('#same'));
const tabId = await sw.evaluate(async () => (await chrome.tabs.query({url: 'http://stream.test/*'}))[0].id);
console.log('blocked list:', JSON.stringify(await sw.evaluate(async (id) => (await chrome.storage.session.get('tabs')).tabs[id], tabId)));
await page.waitForTimeout(1500); const badge = await sw.evaluate((id) => chrome.action.getBadgeText({tabId: id}), tabId);
console.log('badge', badge);
// popup
const pop = await ctx.newPage();
await pop.goto(`chrome-extension://${extId}/popup/popup.html?tabId=${tabId}`);
await pop.waitForTimeout(500);
console.log('popup text:', (await pop.innerText('body')).replace(/\n+/g,' | ').slice(0,500));
await pop.screenshot({ path: '/tmp/popup.png' });
await pop.close();
await step('8 liste noire', () => page.click('#bl'), 1500);
console.log('blocked page text:', (await page.innerText('body')).replace(/\n+/g,' | ').slice(0,300));
await page.screenshot({ path: '/tmp/blocked.png' });
await page.click('#go'); await page.waitForTimeout(1500); console.log('apres ouvrir quand meme:', page.url());
await page.goto('http://stream.test/index.html');
// autoriser le site
await sw.evaluate(() => chrome.storage.local.set({ allowedSites: ['stream.test'] }));
await page.reload(); await page.waitForTimeout(800);
await step('9 autorise: window.open', () => page.click('#b1'));
await ctx.close();

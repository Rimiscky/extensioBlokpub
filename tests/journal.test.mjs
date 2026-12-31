// Tests du journal « laissé passer » et du blocage des redirections en chaîne : node tests/journal.test.mjs (serveur local intégré).
import { createRequire } from 'module';
import http from 'http';
import https from 'https';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const ext = new URL('../extension', import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-'));
let web, webTls, ctx, sw, page, extId;

// Même forme que les identifiants de clic de la régie Adcash, avec une adresse IP fictive (2001:db8::1).
const FAKE_ID = '1700000000100010FR20010db8000000000000000000000001deadbeefI';
const HOME = `<title>stream</title><body style="height:900px">
<a id="go" href="/go?token=secret" target="_blank">Lien de sortie</a>
<button id="popgo" onclick="window.open('/go')">lecture</button>
<button id="popjs" onclick="window.open('/saut')">lecture</button>
<button id="slow" onclick="location.href='/lent'">suivant</button>
<a id="muet" href="/episode" onmousedown="this.href='http://pub.test/piege'" target="_blank">Episode 2</a>
<a id="episode" href="/episode2">Episode 3</a>
<a id="regie" href="http://promo.test/page.html?a=ac&c=${FAKE_ID}&s=1">Promo</a>
<a id="regie2" href="http://promo.test/fr/partner?utm_source=adcash&utm_id=1">Promo 2</a>
<button id="ad" onclick="window.open('http://pub.test/')">pub directe</button>
<button id="late" onclick="setTimeout(()=>location.href='http://tardif.test/', 2000)">pause</button>
<a id="real" href="http://ami.test/">Un vrai lien</a>
<a id="store" href="/store" target="_blank">plugin</a>`;

function serve(req, res) {
  const url = req.headers.host + req.url;
  const to = (location) => { res.writeHead(302, { location }); res.end(); };
  res.setHeader('content-type', 'text/html');
  if (req.headers.host === 'stream.test' && req.url.startsWith('/go')) return to('http://relais.test/r?id=42');
  if (req.headers.host === 'relais.test') return to('http://etape.test/');
  if (req.headers.host === 'etape.test') return res.end('<script>setTimeout(()=>location.replace("http://final.test/page?x=1"),300)</script>');
  if (url === 'stream.test/saut') return res.end('<script>setTimeout(()=>location.replace("http://pub.test/js"),400)</script>');
  if (url === 'stream.test/lent') return setTimeout(() => to('http://pub.test/lent'), 2000);
  if (url === 'stream.test/episode2') return res.end('<script>location.replace("http://lecteur.test/")</script>');
  if (url === 'stream.test/store') return to('https://chromewebstore.google.com/detail/faux/abc');
  if (req.headers.host === 'stream.test') return res.end(HOME);
  res.end('<title>' + req.headers.host + '</title>ok');
}
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));

before(async () => {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=chromewebstore.google.com',
    '-keyout', tmp + '/k.pem', '-out', tmp + '/c.pem'], { stdio: 'ignore' });
  web = http.createServer(serve);
  webTls = https.createServer({ key: fs.readFileSync(tmp + '/k.pem'), cert: fs.readFileSync(tmp + '/c.pem') }, serve);
  const p = await listen(web), ps = await listen(webTls);
  ctx = await chromium.launchPersistentContext(tmp + '/profil', {
    headless: true, channel: 'chromium',
    env: { ...process.env, NO_PROXY: '.test,chromewebstore.google.com', no_proxy: '.test,chromewebstore.google.com' },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--ignore-certificate-errors',
      `--host-resolver-rules=MAP *.test 127.0.0.1:${p}, MAP chromewebstore.google.com 127.0.0.1:${ps}`],
  });
  sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  extId = sw.url().split('/')[2];
  await new Promise((r) => setTimeout(r, 3000));
});
after(async () => { await ctx?.close(); web?.close(); webTls?.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const p of ctx.pages().slice(1)) await p.close();
  page = await ctx.newPage();
  await page.goto('http://stream.test/');
  await page.waitForTimeout(400);
  await sw.evaluate(() => chrome.storage.local.remove('journal'));
});
const journal = () => sw.evaluate(async () => (await chrome.storage.local.get({ journal: [] })).journal);
const click = async (id, wait = 1800) => { await page.click(id); await page.waitForTimeout(wait); };

test('note toute la chaîne d’un onglet qui part du même site puis redirige, sans les paramètres', async () => {
  await click('#go');
  const j = await journal();
  assert.equal(j.length, 1);
  assert.equal(j[0].kind, 'tab');
  assert.equal(j[0].reason, 'redirected');
  assert.equal(j[0].from, 'http://stream.test/');
  assert.deepEqual(j[0].hops, ['http://stream.test/go', 'http://relais.test/r', 'http://etape.test/', 'http://final.test/page']);
});

test('ne note pas un onglet qui a été bloqué', async () => {
  await click('#ad');
  assert.deepEqual(await journal(), []);
  // Deuxième filet : onglet ouvert par l'événement natif puis fermé par l'extension.
  await page.evaluate(() => { const a = document.createElement('a'); a.href = 'http://pub.test/'; a.target = '_blank'; a.id = 'x'; document.body.append(a); a.click(); });
  await page.waitForTimeout(1200);
  assert.equal(ctx.pages().some((p) => p.url().includes('pub.test')), false);
  assert.deepEqual(await journal(), []);
});

test('note une redirection tardive de la page', async () => {
  await click('#late', 3500);
  const j = await journal();
  assert.equal(j.length, 1);
  assert.equal(j[0].kind, 'redirect');
  assert.equal(j[0].reason, 'no-click');
  assert.deepEqual(j[0].hops, ['http://tardif.test/']);
});

test('distingue un vrai lien cliqué', async () => {
  await click('#real');
  assert.deepEqual((await journal()).map((e) => [e.reason, e.hops]), [['link', ['http://ami.test/']]]);
});

test('ne note pas une adresse ouverte par la personne', async () => {
  await page.goto('http://ami.test/');
  await page.waitForTimeout(400);
  assert.deepEqual(await journal(), []);
});

test('voit les pages d’installation d’extensions du Chrome Web Store', async () => {
  await click('#store');
  const j = await journal();
  assert.equal(j.length, 1, ctx.pages().map((p) => p.url()).join(' '));
  assert.equal(j[0].hops.at(-1), 'https://chromewebstore.google.com/detail/faux/abc');
});

test('indique que le site est autorisé', async () => {
  await sw.evaluate(() => chrome.storage.local.set({ allowedSites: ['stream.test'] }));
  await page.waitForTimeout(300);
  await click('#ad');
  await sw.evaluate(() => chrome.storage.local.set({ allowedSites: [] }));
  assert.deepEqual((await journal()).map((e) => e.reason), ['allowed-site']);
});

test('la page du journal affiche, copie, retire et vide', async () => {
  await click('#go');
  await page.goto('http://stream.test/');
  await page.waitForTimeout(300);
  await click('#real');
  const jp = await ctx.newPage();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await jp.goto(`chrome-extension://${extId}/journal/journal.html`);
  await jp.waitForSelector('#list > li');
  assert.equal(await jp.locator('#list > li').count(), 1, 'vrais liens masqués au départ');
  await jp.screenshot({ path: '/tmp/journal.png' });
  await jp.click('#copy');
  await jp.waitForFunction(() => document.getElementById('copy').textContent.includes('Copié'));
  const text = await jp.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /stream\.test/);
  assert.match(text, /relais\.test\/r/);
  assert.match(text, /final\.test\/page/);
  assert.doesNotMatch(text, /secret|ami\.test/);
  await jp.check('#showLinks');
  assert.equal(await jp.locator('#list > li').count(), 2);
  await jp.locator('#list > li').first().locator('button').click();
  await jp.waitForFunction(() => document.querySelectorAll('#list > li').length === 1);
  await jp.click('#clear');
  await jp.waitForFunction(() => document.querySelectorAll('#list > li').length === 0);
  assert.deepEqual(await journal(), []);
});

test('la fenêtre de l’icône montre les derniers passages', async () => {
  await click('#go');
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: 'http://stream.test/*' }))[0].id);
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${extId}/popup/popup.html?tabId=${tabId}`);
  await pop.waitForSelector('#passed li');
  assert.match(await pop.innerText('#passed'), /final\.test/);
  await pop.setViewportSize({ width: 340, height: 560 });
  await pop.screenshot({ path: '/tmp/popup.png' });
});

const open = () => ctx.pages().map((p) => p.url()).filter((u) => /pub|relais|etape|final/.test(u));

test('ferme un onglet sans vrai lien, parti du même site puis redirigé par le serveur', async () => {
  await click('#popgo');
  assert.deepEqual(open(), []);
  assert.deepEqual(await journal(), []);
});

test('ferme un onglet sans vrai lien, parti du même site puis redirigé par script', async () => {
  await click('#popjs');
  assert.deepEqual(open(), []);
});

test('annule une redirection après un clic même si le serveur est lent', async () => {
  await click('#slow', 3500);
  assert.equal(page.url(), 'http://stream.test/');
});

test('refuse un lien dont l’adresse change au moment du clic', async () => {
  await click('#muet');
  assert.deepEqual(open(), []);
});

test('laisse un vrai lien passer par une page intermédiaire', async () => {
  await click('#episode');
  assert.equal(page.url(), 'http://lecteur.test/');
});

test('bloque les pages d’arrivée de la régie Adcash quel que soit leur site', async () => {
  for (const id of ['#regie', '#regie2']) {
    await page.goto('http://stream.test/');
    await click(id, 800);
    assert.match(page.url(), /blocked\.html/, id);
  }
  await page.goto('http://promo.test/page.html?a=ac&c=1700000000100010&s=1');
  assert.match(page.url(), /^http:\/\/promo\.test/);
});

test('un site ne peut ni couper l’extension ni vider le journal', async () => {
  await click('#go');
  await page.evaluate(() => {
    for (const type of ['setEnabled', 'clearJournal']) {
      document.dispatchEvent(new CustomEvent('stopredir:to-bridge', { detail: JSON.stringify({ type, enabled: false }) }));
    }
  });
  await page.waitForTimeout(500);
  assert.notEqual((await sw.evaluate(() => chrome.storage.local.get('enabled'))).enabled, false);
  assert.equal((await journal()).length, 1);
});

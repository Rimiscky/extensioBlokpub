// Cœur de l'extension (service worker).
// Version Safari : pas de module ES, le calcul du « site » est copié ici.
// « Site » = domaine principal : video.exemple.com et www.exemple.com sont le même site.
const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'gov', 'gouv', 'edu', 'ac', 'asso', 'ne', 'or', 'go', 'gob', 'nic', 'mil', 'ltd', 'plc', 'sch']);

function siteOf(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return siteOfHost(u.hostname);
}

function siteOfHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/\.$/, '');
  if (!h) return null;
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return h;
  const p = h.split('.');
  if (p.length <= 2) return h;
  const sld = p[p.length - 2], tld = p[p.length - 1];
  if (tld.length === 2 && SECOND_LEVEL.has(sld)) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}


const LISTS = [
  {
    id: 'popupads',
    name: 'HaGeZi Pop-Up Ads',
    urls: [
      'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/popupads-onlydomains.txt',
      'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/wildcard/popupads-onlydomains.txt',
    ],
    seed: 'lists/popupads.txt',
  },
  {
    id: 'tif-mini',
    name: 'HaGeZi Threat Intelligence (mini)',
    urls: [
      'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt',
      'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/wildcard/tif.mini-onlydomains.txt',
    ],
    seed: 'lists/tif-mini.txt',
  },
];

const RULE_ALLOWED_SITES = 1;
const RULE_DISABLED = 2;
const RULE_LIST_FIRST = 100;
const RULE_LIST_LAST = 199;
const RULE_SESSION_FIRST = 1000;
const CHUNK = 25000;
const SAFARI_SIZES = [150000, 120000, 100000, 80000, 60000, 40000, 25000, 10000];
const CLICK_WINDOW_MS = 1500;
const INTENT_WINDOW_MS = 3000;
const DAY_MIN = 24 * 60;
const MAX_ENTRIES = 50;

// ---------- Réglages ----------
async function getSettings() {
  const s = await chrome.storage.local.get({ enabled: true, allowedSites: [] });
  return { enabled: s.enabled !== false, allowedSites: Array.isArray(s.allowedSites) ? s.allowedSites : [] };
}
async function isAllowedSite(site) {
  if (!site) return false;
  const { allowedSites } = await getSettings();
  return allowedSites.includes(site);
}

// ---------- Mémoire des onglets (survit au sommeil du service worker) ----------
async function getTabs() {
  const { tabs } = await chrome.storage.session.get({ tabs: {} });
  return tabs;
}
let tabsWrite = Promise.resolve();
function updateTab(tabId, fn) {
  tabsWrite = tabsWrite.then(async () => {
    const tabs = await getTabs();
    const t = tabs[tabId] || { site: null, url: null, blocked: [] };
    const res = fn(t);
    if (res === null) delete tabs[tabId]; else tabs[tabId] = t;
    await chrome.storage.session.set({ tabs });
    return t;
  }).catch((e) => console.warn(e));
  return tabsWrite;
}

async function refreshBadge(tabId) {
  const tabs = await getTabs();
  const n = tabs[tabId] ? tabs[tabId].blocked.length : 0;
  try {
    await chrome.action.setBadgeText({ tabId, text: n ? String(n) : '' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#d93025' });
  } catch {}
}

async function recordBlocked(tabId, entry) {
  if (tabId == null || tabId < 0) return;
  await updateTab(tabId, (t) => {
    const time = Date.now();
    // Évite les doublons (même adresse bloquée deux fois en moins de 2 s)
    if (t.blocked.some((b) => b.url === entry.url && time - b.time < 2000)) return;
    t.blocked.unshift({ ...entry, time });
    t.blocked.length = Math.min(t.blocked.length, MAX_ENTRIES);
  });
  await refreshBadge(tabId);
}

// ---------- Clics récents (en mémoire : quelques secondes suffisent) ----------
const intents = new Map(); // tabId -> [{site, time}]
const clicks = new Map();  // tabId -> time du dernier clic hors lien
function addIntent(tabId, site) {
  const now = Date.now();
  const list = (intents.get(tabId) || []).filter((i) => now - i.time < INTENT_WINDOW_MS * 2);
  list.push({ site, time: now });
  intents.set(tabId, list);
}
function hasIntent(tabId, site) {
  const now = Date.now();
  return (intents.get(tabId) || []).some((i) => now - i.time < INTENT_WINDOW_MS && (!site || i.site === site));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 1) Nouveaux onglets ouverts par une page ----------
const pendingNewTabs = new Map(); // tabId -> {sourceTabId, time}

async function sourceSiteOf(tabId) {
  const tabs = await getTabs();
  if (tabs[tabId] && tabs[tabId].site) return tabs[tabId].site;
  try { return siteOf((await chrome.tabs.get(tabId)).url); } catch { return null; }
}

async function evaluateNewTab(tabId, sourceTabId, url) {
  const { enabled } = await getSettings();
  if (!enabled) return;
  const target = siteOf(url);
  if (!target) return;
  const source = await sourceSiteOf(sourceTabId);
  if (!source || target === source) return;
  if (await isAllowedSite(source)) return;
  if (hasIntent(sourceTabId, target)) return;
  await sleep(300); // laisse le temps au message « vrai clic » d'arriver
  if (hasIntent(sourceTabId, target)) return;
  try { await chrome.tabs.remove(tabId); } catch { return; }
  await recordBlocked(sourceTabId, { kind: 'tab', url });
}

// Safari ne fournit pas toujours cet événement : on s'en passe alors (main.js bloque déjà window.open).
if (chrome.webNavigation.onCreatedNavigationTarget) chrome.webNavigation.onCreatedNavigationTarget.addListener((d) => {
  if (siteOf(d.url)) evaluateNewTab(d.tabId, d.sourceTabId, d.url);
  else pendingNewTabs.set(d.tabId, { sourceTabId: d.sourceTabId, time: Date.now() });
});

// ---------- 2) Redirections de l'onglet lui-même (filet de sécurité) ----------
const lastAttempt = new Map(); // tabId -> {url, time} (pour la page « bloqué »)
const restoring = new Map();   // tabId -> {site, url, time}

chrome.webNavigation.onBeforeNavigate.addListener((d) => {
  if (d.frameId !== 0) return;
  lastAttempt.set(d.tabId, { url: d.url, time: Date.now() });
  chrome.storage.session.set({ ['attempt_' + d.tabId]: { url: d.url, time: Date.now() } }).catch(() => {});
  const p = pendingNewTabs.get(d.tabId);
  if (p && siteOf(d.url)) {
    pendingNewTabs.delete(d.tabId);
    if (Date.now() - p.time < 10000) evaluateNewTab(d.tabId, p.sourceTabId, d.url);
  }
});

chrome.webNavigation.onCommitted.addListener(async (d) => {
  if (d.frameId !== 0) return;
  const newSite = siteOf(d.url);
  const quals = d.transitionQualifiers || [];
  const tabs = await getTabs();
  const prev = tabs[d.tabId] || null;

  // Après un retour en arrière forcé : vérifier qu'on est bien revenu sur le bon site
  const r = restoring.get(d.tabId);
  if (r && Date.now() - r.time < 5000) {
    restoring.delete(d.tabId);
    if (newSite !== r.site) { try { await chrome.tabs.update(d.tabId, { url: r.url }); } catch {} }
    await refreshBadge(d.tabId);
    return;
  }

  let blockIt = false;
  if (prev && prev.site && newSite && newSite !== prev.site
      && d.transitionType === 'link'
      && !quals.includes('forward_back') && !quals.includes('from_address_bar')) {
    const lastClick = clicks.get(d.tabId) || 0;
    const { enabled } = await getSettings();
    if (enabled && Date.now() - lastClick < CLICK_WINDOW_MS && !hasIntent(d.tabId, null)
        && !(await isAllowedSite(prev.site))) {
      blockIt = true;
    }
  }

  if (blockIt) {
    restoring.set(d.tabId, { site: prev.site, url: prev.url, time: Date.now() });
    await recordBlocked(d.tabId, { kind: 'redirect', url: d.url });
    try { await chrome.tabs.goBack(d.tabId); }
    catch { restoring.delete(d.tabId); try { await chrome.tabs.update(d.tabId, { url: prev.url }); } catch {} }
    return;
  }

  if (!newSite) return; // page interne, page « bloqué », etc.
  await updateTab(d.tabId, (t) => {
    if (t.site !== newSite && !quals.includes('forward_back')) t.blocked = [];
    t.site = newSite;
    t.url = d.url;
  });
  await refreshBadge(d.tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  intents.delete(tabId); clicks.delete(tabId); lastAttempt.delete(tabId); pendingNewTabs.delete(tabId); restoring.delete(tabId);
  updateTab(tabId, () => null);
  chrome.storage.session.remove('attempt_' + tabId).catch(() => {});
});

// ---------- 3) Listes de sites publicitaires / dangereux ----------
function parseList(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith('#')) continue;
    if (/^[a-z0-9][a-z0-9.-]*\.[a-z0-9-]+$/.test(line)) out.push(line);
  }
  return out;
}

async function fetchText(urls) {
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        if (text.length > 1000) return text;
      }
    } catch {}
  }
  return null;
}

// Sites de la liste actuellement appliqués (pour compter ce que Safari a bloqué).
let listSet = null;
async function getListSet() {
  if (listSet) return listSet;
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  listSet = new Set();
  for (const r of rules) {
    if (r.id >= RULE_LIST_FIRST && r.id <= RULE_LIST_LAST && r.condition.requestDomains) {
      for (const d of r.condition.requestDomains) listSet.add(d);
    }
  }
  return listSet;
}
function inList(set, url) {
  let h;
  try { h = new URL(url).hostname.toLowerCase(); } catch { return false; }
  for (let p = h; p.includes('.'); p = p.slice(p.indexOf('.') + 1)) if (set.has(p)) return true;
  return false;
}
// Quand Safari bloque une page de la liste, il affiche son propre message d'erreur.
// On le note quand même dans la liste de l'icône (avec « Ouvrir » pour passer outre).
chrome.webNavigation.onErrorOccurred.addListener(async (d) => {
  if (d.frameId !== 0 || !siteOf(d.url)) return;
  try {
    const { enabled } = await getSettings();
    if (enabled && inList(await getListSet(), d.url)) await recordBlocked(d.tabId, { kind: 'list', url: d.url });
  } catch {}
});

function blocklistRules(domains) {
  const addRules = [];
  for (let i = 0, id = RULE_LIST_FIRST; i < domains.length && id <= RULE_LIST_LAST; i += CHUNK, id++) {
    addRules.push({
      id,
      priority: 1,
      // Safari sur iPhone ignore les redirections vers une page de l'extension : on bloque simplement.
      action: { type: 'block' },
      condition: { requestDomains: domains.slice(i, i + CHUNK), resourceTypes: ['main_frame'] },
    });
  }
  return addRules;
}

// Version Safari : Safari refuse les listes trop longues. On essaie la liste entière,
// puis des tailles plus petites (les sites de pop-ups publicitaires passent en premier),
// et on garde la plus grande que Safari accepte. Renvoie le nombre de sites appliqués.
async function applyBlocklist(domains) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.filter((r) => r.id >= RULE_LIST_FIRST && r.id <= RULE_LIST_LAST).map((r) => r.id);
  const sizes = [domains.length, ...SAFARI_SIZES.filter((n) => n < domains.length)];
  let lastError = null;
  for (const n of sizes) {
    try {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: blocklistRules(domains.slice(0, n)) });
      listSet = new Set(domains.slice(0, n));
      return n;
    } catch (e) { lastError = e; }
  }
  throw lastError || new Error('Règles refusées par Safari');
}

let updating = null;
async function updateLists({ fromSeed = false } = {}) {
  if (updating) return updating;
  updating = (async () => {
    const all = new Set();
    for (const list of LISTS) {
      const text = fromSeed
        ? await (await fetch(chrome.runtime.getURL(list.seed))).text()
        : await fetchText(list.urls);
      if (!text) throw new Error('Téléchargement impossible : ' + list.name);
      for (const d of parseList(text)) all.add(d);
    }
    const applied = await applyBlocklist([...all]);
    const info = { updatedAt: Date.now(), count: applied, total: all.size, source: fromSeed ? 'seed' : 'internet' };
    await chrome.storage.local.set({ listInfo: info });
    await chrome.storage.local.remove('listError');
    return info;
  })();
  try { return await updating; } finally { updating = null; }
}

async function updateListsOnline() {
  try {
    const info = await updateLists();
    chrome.alarms.clear('retry-lists');
    return { ok: true, info };
  } catch (e) {
    chrome.alarms.create('retry-lists', { delayInMinutes: 60 });
    await chrome.storage.local.set({ listError: 'online: ' + String(e && e.message || e) });
    return { ok: false, error: String(e && e.message || e) };
  }
}

// ---------- Règles « autoriser ce site » et interrupteur général ----------
async function syncRules() {
  const { enabled, allowedSites } = await getSettings();
  const addRules = [];
  if (allowedSites.length) {
    addRules.push({
      id: RULE_ALLOWED_SITES, priority: 2, action: { type: 'allow' },
      condition: { initiatorDomains: allowedSites, resourceTypes: ['main_frame'] },
    });
  }
  if (!enabled) {
    addRules.push({ id: RULE_DISABLED, priority: 100, action: { type: 'allow' }, condition: { resourceTypes: ['main_frame'] } });
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ALLOWED_SITES, RULE_DISABLED], addRules });
}

async function allowOnce(url) {
  // « Ouvrir quand même » : laisse passer ce site jusqu'à la fermeture du navigateur.
  const site = siteOf(url);
  if (!site) return;
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  if (rules.some((r) => r.condition.requestDomains && r.condition.requestDomains.includes(site))) return;
  const id = Math.max(RULE_SESSION_FIRST - 1, ...rules.map((r) => r.id)) + 1;
  await chrome.declarativeNetRequest.updateSessionRules({
    addRules: [{ id, priority: 3, action: { type: 'allow' }, condition: { requestDomains: [site], resourceTypes: ['main_frame'] } }],
  });
}

// ---------- Démarrage ----------
async function ensureAlarm() {
  const a = await chrome.alarms.get('update-lists');
  if (!a) chrome.alarms.create('update-lists', { periodInMinutes: DAY_MIN, delayInMinutes: DAY_MIN });
}

chrome.runtime.onInstalled.addListener(async () => {
  await syncRules();
  await ensureAlarm();
  const { listInfo } = await chrome.storage.local.get('listInfo');
  if (!listInfo) {
    try { await updateLists({ fromSeed: true }); } catch (e) { console.warn(e); await chrome.storage.local.set({ listError: 'seed: ' + String(e && e.message || e) }); }
  }
  await updateListsOnline();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarm();
  const { listInfo } = await chrome.storage.local.get('listInfo');
  if (!listInfo || Date.now() - listInfo.updatedAt > DAY_MIN * 60000) await updateListsOnline();
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'update-lists' || a.name === 'retry-lists') updateListsOnline();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.enabled || changes.allowedSites)) syncRules();
});

// ---------- Messages (pages, fenêtre de l'icône, page « bloqué ») ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => sendResponse({ error: String(e) }));
  return true;
});

async function handle(msg, sender) {
  const tabId = sender.tab ? sender.tab.id : undefined;
  switch (msg.type) {
    // --- depuis les pages web ---
    case 'getConfig': {
      const { enabled, allowedSites } = await getSettings();
      const topSite = sender.tab ? siteOf(sender.tab.url) : null;
      return { enabled, allowed: !!topSite && allowedSites.includes(topSite), topSite };
    }
    case 'intent':
      if (tabId != null && typeof msg.site === 'string') addIntent(tabId, msg.site);
      return true;
    case 'click':
      if (tabId != null) clicks.set(tabId, Date.now());
      return true;
    case 'blocked':
      if (tabId != null && typeof msg.url === 'string' && (msg.kind === 'popup' || msg.kind === 'redirect')) {
        await recordBlocked(tabId, { kind: msg.kind, url: msg.url });
      }
      return true;

    // --- depuis la page « bloqué » ---
    case 'getBlockedInfo': {
      let a = tabId != null ? lastAttempt.get(tabId) : null;
      if (!a && tabId != null) a = (await chrome.storage.session.get('attempt_' + tabId))['attempt_' + tabId];
      if (a && tabId != null) await recordBlocked(tabId, { kind: 'list', url: a.url });
      return { url: a ? a.url : null };
    }
    case 'allowOnceAndGo':
      await allowOnce(msg.url);
      return true;

    // --- depuis la fenêtre de l'icône ---
    case 'getPopupState': {
      const { enabled, allowedSites } = await getSettings();
      const tabs = await getTabs();
      const t = tabs[msg.tabId] || null;
      let site = t && t.site;
      if (!site) { try { site = siteOf((await chrome.tabs.get(msg.tabId)).url); } catch {} }
      const { listInfo, listError } = await chrome.storage.local.get(['listInfo', 'listError']);
      return { listError: listError || null, enabled, site, allowed: !!site && allowedSites.includes(site), blocked: t ? t.blocked : [], listInfo: listInfo || null };
    }
    case 'setAllowed': {
      const { allowedSites } = await getSettings();
      const set = new Set(allowedSites);
      if (msg.allowed) set.add(msg.site); else set.delete(msg.site);
      await chrome.storage.local.set({ allowedSites: [...set].sort() });
      return true;
    }
    case 'setEnabled':
      await chrome.storage.local.set({ enabled: !!msg.enabled });
      return true;
    case 'openBlocked': {
      await allowOnce(msg.url);
      let index;
      try { index = (await chrome.tabs.get(msg.tabId)).index + 1; } catch {}
      await chrome.tabs.create({ url: msg.url, index, active: true });
      await updateTab(msg.tabId, (t) => { t.blocked = t.blocked.filter((b) => b.url !== msg.url); });
      await refreshBadge(msg.tabId);
      return true;
    }
    case 'updateListsNow':
      return updateListsOnline();
    default:
      return false;
  }
}

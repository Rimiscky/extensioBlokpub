// Journal de ce que l'extension a LAISSÉ PASSER vers un autre site.
// Il reste dans le navigateur (storage.local) : rien n'est envoyé nulle part.
const MAX_ENTRIES = 200;
const MAX_HOPS = 12;
const KEEP_MS = 7 * 24 * 3600 * 1000;
const FOLLOW_MS = 15000; // une nouvelle étape sans clic dans ce délai prolonge la même entrée

// Les paramètres (après « ? » ou « # ») peuvent contenir des données privées : on ne les garde pas.
export function cleanUrl(url) {
  try { const u = new URL(url); return u.origin + u.pathname; } catch { return String(url); }
}
function pushHops(hops, urls) {
  for (const url of urls.map(cleanUrl)) if (hops.at(-1) !== url) hops.push(url);
  if (hops.length > MAX_HOPS) hops.splice(1, hops.length - MAX_HOPS); // garde le départ et la fin
}

export async function readJournal() {
  const { journal } = await chrome.storage.local.get({ journal: [] });
  return journal.filter((e) => Date.now() - e.time < KEEP_MS);
}
let queue = Promise.resolve();
function change(fn) {
  queue = queue.then(async () => {
    const journal = fn(await readJournal());
    await chrome.storage.local.set({ journal: journal.slice(0, MAX_ENTRIES) });
  }).catch((e) => console.warn(e));
  return queue;
}

// Onglets que l'extension vient de fermer : leurs pages n'ont pas « passé ».
const blockedTabs = new Set();
export function forgetBlockedTab(tabId) {
  blockedTabs.add(tabId);
  return change((j) => j.filter((e) => e.tabId !== tabId || Date.now() - e.last > FOLLOW_MS));
}

export function recordPassed({ tabId, kind, from, urls, reason, follows }) {
  return change((j) => {
    if (blockedTabs.has(tabId)) return j;
    const time = Date.now();
    const prev = follows && j.find((e) => e.tabId === tabId && time - e.last < FOLLOW_MS);
    if (prev) {
      pushHops(prev.hops, urls);
      prev.last = time;
      if (prev.reason === 'link') prev.reason = 'redirected';
      return j;
    }
    const entry = { id: crypto.randomUUID(), tabId, time, last: time, kind, reason, from: cleanUrl(from), hops: [] };
    pushHops(entry.hops, urls);
    return [entry, ...j];
  });
}
export const removeEntry = (id) => change((j) => j.filter((e) => e.id !== id));
export const clearJournal = () => change(() => []);

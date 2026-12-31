import { readJournal } from '../lib/journal.js';
import { KIND as PASSED_KIND, hostOf } from '../lib/journal-text.js';

const KIND = { tab: 'Nouvel onglet fermé', popup: 'Pop-up empêchée', redirect: 'Redirection annulée', list: 'Site de la liste noire' };
const $ = (id) => document.getElementById(id);
let tabId = null;

function domainOf(url) { try { return new URL(url).hostname; } catch { return url; } }
function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'il y a ' + s + ' s';
  const m = Math.round(s / 60);
  if (m < 60) return 'il y a ' + m + ' min';
  return 'il y a ' + Math.round(m / 60) + ' h';
}

async function render() {
  const st = await chrome.runtime.sendMessage({ type: 'getPopupState', tabId });
  $('enabled').checked = st.enabled;
  $('disabledNote').hidden = st.enabled;

  if (st.site) {
    $('siteBox').hidden = false;
    $('site').textContent = st.site;
    $('allowBtn').textContent = st.allowed ? 'Ne plus autoriser ce site' : 'Autoriser ce site (ne rien bloquer ici)';
    $('allowBtn').classList.toggle('danger', st.allowed);
    $('allowedNote').hidden = !st.allowed;
    $('allowBtn').onclick = async () => {
      await chrome.runtime.sendMessage({ type: 'setAllowed', site: st.site, allowed: !st.allowed });
      if (!st.allowed) chrome.tabs.reload(tabId);
      render();
    };
  } else {
    $('siteBox').hidden = true;
  }

  const list = $('list');
  list.textContent = '';
  for (const b of st.blocked) {
    const li = document.createElement('li');
    const what = document.createElement('div');
    what.className = 'what';
    const dom = document.createElement('div');
    dom.className = 'dom';
    dom.textContent = domainOf(b.url);
    dom.title = b.url;
    const kind = document.createElement('div');
    kind.className = 'kind';
    kind.textContent = (KIND[b.kind] || 'Bloqué') + ' · ' + ago(b.time);
    what.append(dom, kind);
    const btn = document.createElement('button');
    btn.textContent = 'Ouvrir';
    btn.title = 'Ouvrir quand même dans un nouvel onglet';
    btn.onclick = async () => { await chrome.runtime.sendMessage({ type: 'openBlocked', tabId, url: b.url }); window.close(); };
    li.append(what, btn);
    list.append(li);
  }
  $('count').textContent = st.blocked.length;
  $('empty').hidden = st.blocked.length > 0;

  const passed = (await readJournal()).filter((e) => e.reason !== 'link').slice(0, 3);
  $('passed').replaceChildren(...passed.map((e) => {
    const row = document.createElement('li');
    const what = document.createElement('div');
    what.className = 'what';
    const dom = document.createElement('div');
    dom.className = 'dom';
    dom.textContent = hostOf(e.hops.at(-1));
    dom.title = e.hops.join('\n');
    const kind = document.createElement('div');
    kind.className = 'kind';
    kind.textContent = `${PASSED_KIND[e.kind]} depuis ${hostOf(e.from)} · ${ago(e.time)}`;
    what.append(dom, kind);
    row.append(what);
    return row;
  }));
  $('passedEmpty').hidden = passed.length > 0;

  const li = st.listInfo;
  $('listInfo').textContent = li
    ? `Liste : ${li.count.toLocaleString('fr-FR')} sites · ${li.source === 'seed' ? 'copie intégrée' : 'à jour ' + new Date(li.updatedAt).toLocaleDateString('fr-FR')}`
    : 'Liste : en préparation…';
}

$('enabled').addEventListener('change', async (e) => {
  await chrome.runtime.sendMessage({ type: 'setEnabled', enabled: e.target.checked });
  render();
});

$('journalBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('journal/journal.html') });
  window.close();
});

$('updateBtn').addEventListener('click', async () => {
  $('updateBtn').disabled = true;
  $('updateBtn').textContent = 'Mise à jour…';
  const r = await chrome.runtime.sendMessage({ type: 'updateListsNow' });
  $('updateBtn').disabled = false;
  $('updateBtn').textContent = r && r.ok ? 'À jour ✓' : 'Échec, réessayer';
  render();
});

(async () => {
  const forced = Number(new URLSearchParams(location.search).get('tabId'));
  if (forced) tabId = forced;
  else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab ? tab.id : null;
  }
  render();
})();

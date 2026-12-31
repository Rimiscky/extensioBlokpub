import { readJournal } from '../lib/journal.js';
import { KIND, REASON } from '../lib/journal-text.js';

const $ = (id) => document.getElementById(id);
const when = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
let shown = [];

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text) n.textContent = text;
  return n;
}
function row(e) {
  const li = el('li');
  const what = el('div', 'what');
  const hops = el('ol', 'hops');
  hops.append(...[e.from, ...e.hops].map((u) => el('li', '', u)));
  what.append(el('div', 'meta', `${when(e.time)} · ${KIND[e.kind]}`), hops, el('div', 'meta', 'Pourquoi : ' + (REASON[e.reason] || REASON.unknown)));
  const remove = el('button', '', 'Retirer');
  remove.onclick = () => chrome.runtime.sendMessage({ type: 'removeJournalEntry', id: e.id });
  li.append(what, remove);
  return li;
}
async function render() {
  const all = await readJournal();
  shown = all.filter((e) => $('showLinks').checked || e.reason !== 'link');
  $('linkCount').textContent = all.filter((e) => e.reason === 'link').length;
  $('list').replaceChildren(...shown.map(row));
  $('empty').hidden = shown.length > 0;
  $('copy').disabled = !shown.length;
}
function report() {
  const browser = (navigator.userAgentData?.brands || []).map((b) => `${b.brand} ${b.version}`).join(', ');
  const head = `Stop Redirections ${chrome.runtime.getManifest().version} : ${shown.length} passage(s) non bloqué(s)\nNavigateur : ${browser}`;
  return [head, ...shown.map((e, i) =>
    `${i + 1}. ${when(e.time)} | ${KIND[e.kind]} | ${REASON[e.reason] || REASON.unknown}\n   départ : ${e.from}\n${e.hops.map((u) => '   -> ' + u).join('\n')}`)].join('\n\n');
}

$('showLinks').onchange = render;
$('clear').onclick = () => chrome.runtime.sendMessage({ type: 'clearJournal' });
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(report()); $('copy').textContent = 'Copié ✓'; }
  catch { $('copy').textContent = 'Échec de la copie'; }
  setTimeout(() => { $('copy').textContent = 'Copier la liste'; }, 2000);
};
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.journal) render(); });
render();

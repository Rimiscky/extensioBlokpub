// Monde isolé de l'extension : fait le lien entre le script de la page (main.js) et le cœur de l'extension.
(() => {
  const TO_BRIDGE = 'stopredir:to-bridge';
  const FROM_BRIDGE = 'stopredir:from-bridge';

  function push(cfg) {
    document.dispatchEvent(new CustomEvent(FROM_BRIDGE, { detail: JSON.stringify(cfg) }));
  }

  document.addEventListener(TO_BRIDGE, (e) => {
    let msg;
    try { msg = JSON.parse(e.detail); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;
    try {
      chrome.runtime.sendMessage({ from: 'page', ...msg, frameUrl: location.href }).catch(() => {});
    } catch {}
  });

  function refresh() {
    try {
      chrome.runtime.sendMessage({ from: 'page', type: 'getConfig' }).then((cfg) => { if (cfg) push(cfg); }).catch(() => {});
    } catch {}
  }
  // Version Safari : vérifie que main.js tourne bien dans la page. Sinon, l'y injecte.
  let mainHere = false;
  document.addEventListener('stopredir:pong', () => { mainHere = true; }, { once: true });
  document.dispatchEvent(new CustomEvent('stopredir:ping'));
  if (!mainHere) {
    try {
      const s = document.createElement('script');
      s.src = chrome.runtime.getURL('content/main.js');
      s.onload = () => { s.remove(); refresh(); };
      (document.head || document.documentElement).appendChild(s);
    } catch {}
  }
  refresh();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.enabled || changes.allowedSites)) refresh();
  });
})();

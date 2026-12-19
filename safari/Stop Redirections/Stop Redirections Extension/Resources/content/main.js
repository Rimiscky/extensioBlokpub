// Tourne DANS la page (monde « MAIN »), avant les scripts du site.
// 1) Remplace window.open pour refuser les pop-ups vers un autre site sans vrai lien cliqué.
// 2) Annule les redirections de la page vers un autre site juste après un clic (Navigation API).
// 3) Note les vrais clics sur des liens, pour les distinguer des pièges.
(() => {
  // Version Safari : si Safari a lancé ce script dans le monde isolé (et non dans la page),
  // on ne fait rien ici ; bridge.js le réinjecte alors directement dans la page.
  try { if (globalThis.chrome && chrome.runtime && chrome.runtime.id) return; } catch {}
  if (window.__stopRedirectionsLoaded) return;
  Object.defineProperty(window, '__stopRedirectionsLoaded', { value: true });

  const TO_BRIDGE = 'stopredir:to-bridge';
  const FROM_BRIDGE = 'stopredir:from-bridge';
  const CLICK_WINDOW_MS = 1500;
  const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'gov', 'gouv', 'edu', 'ac', 'asso', 'ne', 'or', 'go', 'gob', 'nic', 'mil', 'ltd', 'plc', 'sch']);

  const docDispatch = Document.prototype.dispatchEvent.bind(document);
  const origOpen = window.open;
  const _URL = URL;
  const now = () => performance.timeOrigin + performance.now();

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
  function siteOf(url) {
    try {
      const u = new _URL(url, location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return siteOfHost(u.hostname);
    } catch { return null; }
  }

  const ownSite = siteOf(location.href);
  const config = { enabled: true, allowed: false, topSite: window === window.top ? ownSite : null };

  function send(msg) {
    docDispatch(new CustomEvent(TO_BRIDGE, { detail: JSON.stringify(msg) }));
  }
  // Répond au « es-tu là ? » de bridge.js (preuve que ce script tourne bien dans la page).
  document.addEventListener('stopredir:ping', () => docDispatch(new CustomEvent('stopredir:pong')));
  document.addEventListener(FROM_BRIDGE, (e) => {
    try {
      const c = JSON.parse(e.detail);
      if (typeof c.enabled === 'boolean') config.enabled = c.enabled;
      if (typeof c.allowed === 'boolean') config.allowed = c.allowed;
      if (c.topSite) config.topSite = c.topSite;
    } catch {}
  });

  const active = () => config.enabled && !config.allowed;
  const isSameSite = (site) => !!site && (site === ownSite || site === config.topSite);

  // ---------- Vrais clics ----------
  let lastClick = 0;        // dernier clic de la personne (n'importe où)
  let lastIntent = null;    // { site, time } : dernier vrai lien / formulaire cliqué

  function isTrap(a) {
    // Lien invisible ou géant posé par-dessus la page : c'est un piège à clics.
    try {
      const r = a.getBoundingClientRect();
      const vw = innerWidth || 1, vh = innerHeight || 1;
      if (r.width * r.height > 0.4 * vw * vh) return true;
      for (let el = a; el && el.nodeType === 1; el = el.parentElement) {
        if (parseFloat(getComputedStyle(el).opacity) < 0.1) return true;
      }
      const hasText = (a.textContent || '').trim().length > 0;
      const hasMedia = a.querySelector('img,svg,picture,video,canvas');
      const hasBg = getComputedStyle(a).backgroundImage !== 'none';
      if (!hasText && !hasMedia && !hasBg && !a.getAttribute('aria-label') && !a.title) return true;
    } catch {}
    return false;
  }

  function onPointer(e) {
    if (!e.isTrusted) return;
    lastClick = now();
    const path = e.composedPath ? e.composedPath() : [e.target];
    const a = path.find((n) => n && n.nodeType === 1 && (n.localName === 'a' || n.localName === 'area') && n.href);
    if (a && !isTrap(a)) {
      const site = siteOf(a.href);
      if (site) {
        lastIntent = { site, time: lastClick };
        send({ type: 'intent', site, href: String(a.href) });
        return;
      }
    }
    send({ type: 'click' });
  }
  for (const t of ['pointerdown', 'mousedown', 'click', 'auxclick', 'contextmenu']) {
    window.addEventListener(t, onPointer, true);
  }
  window.addEventListener('keydown', (e) => {
    if (e.isTrusted && (e.key === 'Enter' || e.key === ' ')) {
      const el = document.activeElement;
      if (el && (el.localName === 'a' || el.localName === 'area') && el.href) {
        lastClick = now();
        const site = siteOf(el.href);
        if (site) { lastIntent = { site, time: lastClick }; send({ type: 'intent', site, href: String(el.href) }); }
      }
    }
  }, true);
  window.addEventListener('submit', (e) => {
    if (!e.isTrusted) return;
    const f = e.target;
    const site = siteOf((f && f.action) || location.href);
    lastClick = now();
    if (site) { lastIntent = { site, time: lastClick }; send({ type: 'intent', site, href: String(f.action || '') }); }
  }, true);

  const intended = (site) => !!lastIntent && lastIntent.site === site && now() - lastIntent.time < CLICK_WINDOW_MS * 2;

  // ---------- 1) Pop-ups (window.open) ----------
  function guardedOpen(url, target, features) {
    if (active() && url !== undefined && url !== null && String(url) !== '' && String(url) !== 'about:blank') {
      const site = siteOf(String(url));
      if (site && !isSameSite(site) && !intended(site)) {
        let full = String(url);
        try { full = new _URL(String(url), location.href).href; } catch {}
        send({ type: 'blocked', kind: 'popup', url: full });
        return null;
      }
    }
    return Reflect.apply(origOpen, this, arguments);
  }
  try {
    Object.defineProperty(guardedOpen, 'toString', { value: () => 'function open() { [native code] }' });
    Object.defineProperty(guardedOpen, 'name', { value: 'open' });
  } catch {}
  window.open = guardedOpen;

  // ---------- 2) Redirections de la page elle-même ----------
  if (window === window.top && window.navigation && typeof window.navigation.addEventListener === 'function') {
    window.navigation.addEventListener('navigate', (e) => {
      try {
        if (!active() || !e.cancelable) return;
        if (e.navigationType === 'reload' || e.navigationType === 'traverse') return;
        if (e.hashChange || e.downloadRequest || e.formData) return;
        const dest = e.destination && e.destination.url;
        const site = siteOf(dest);
        if (!site || isSameSite(site)) return;
        if (now() - lastClick > CLICK_WINDOW_MS) return; // pas juste après un clic : on ne touche pas
        if (intended(site)) return;                      // vrai lien vers ce site
        e.preventDefault();
        send({ type: 'blocked', kind: 'redirect', url: dest });
      } catch {}
    });
  }
})();

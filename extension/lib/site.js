// « Site » = domaine principal : video.exemple.com et www.exemple.com sont le même site.
const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'gov', 'gouv', 'edu', 'ac', 'asso', 'ne', 'or', 'go', 'gob', 'nic', 'mil', 'ltd', 'plc', 'sch']);

export function siteOf(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return siteOfHost(u.hostname);
}

export function siteOfHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/\.$/, '');
  if (!h) return null;
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return h;
  const p = h.split('.');
  if (p.length <= 2) return h;
  const sld = p[p.length - 2], tld = p[p.length - 1];
  if (tld.length === 2 && SECOND_LEVEL.has(sld)) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}

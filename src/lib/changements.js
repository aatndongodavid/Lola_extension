// Ce qui a changé entre deux lectures d'une même source.
import { convertir, net } from './nombres.js';
const colonneCle = (t) => { const { types } = convertir(t.lignes, t.entetes.length); const c = types.findIndex((x, i) => x === 'texte' && t.lignes.some((l) => net(l[i]))); return Math.max(0, c); };

export function comparerTableaux(avant, apres) {
  const k = avant.entetes[colonneCle(avant)]; const ka = avant.entetes.indexOf(k); const kb = Math.max(0, apres.entetes.indexOf(k));
  const indexer = (t, c) => { const n = {}; return new Map(t.lignes.map((l) => { const v = net(l[c]); n[v] = (n[v] || 0) + 1; return [`${v}\u0000${n[v]}`, l]; })); };
  const a = indexer(avant, ka); const b = indexer(apres, kb); const nom = (x) => x.split('\u0000')[0];
  const modifiees = [];
  for (const [id, l] of a) {
    const m = b.get(id); if (!m) continue;
    avant.entetes.forEach((e, c) => { const d = apres.entetes.indexOf(e); if (d >= 0 && c === avant.entetes.indexOf(e) && net(l[c]) !== net(m[d])) modifiees.push({ ligne: nom(id), colonne: e, avant: net(l[c]), apres: net(m[d]) }); });
  }
  const r = {
    modifiees, ajoutees: [...b.keys()].filter((x) => !a.has(x)).map(nom), retirees: [...a.keys()].filter((x) => !b.has(x)).map(nom),
    colonnesAjoutees: apres.entetes.filter((e) => !avant.entetes.includes(e)), colonnesRetirees: avant.entetes.filter((e) => !apres.entetes.includes(e)),
  };
  return { ...r, identique: Object.values(r).every((x) => !x.length) };
}

const ENTITES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', agrave: 'à', rsquo: '’', ndash: '–', mdash: '—', euro: '€' };
/** Texte lisible d'une page, sans DOM : utilisable dans le service worker. */
export const texteBrut = (html) => String(html)
  .replace(/<!--[\s\S]*?-->|<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  .replace(/<(br|\/?(?:p|div|li|tr|h[1-6]|section|article|table|ul|ol|header|footer|nav|main))\b[^>]*>/gi, '\n').replace(/<\/t[dh]\s*>/gi, ' | ').replace(/<[^>]*>/g, ' ')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => { const c = d ? Number(d) : x ? parseInt(x, 16) : 0; return c ? (c < 0x110000 ? String.fromCodePoint(c) : '') : ENTITES[n.toLowerCase()] ?? m; })
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

export function comparerTextes(avant, apres) {
  const reste = (x, y) => { const n = new Map(); for (const l of y.split('\n')) n.set(l, (n.get(l) || 0) + 1); return x.split('\n').filter((l) => { const k = n.get(l) || 0; if (k) n.set(l, k - 1); return l && !k; }); };
  return { ajouts: reste(apres, avant), retraits: reste(avant, apres) };
}

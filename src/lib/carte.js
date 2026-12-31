// Carte par zones : association des noms, classes de couleur, tracés.
import { colonnesNombres } from './graphique.js';
import { cle } from './texte.js';
export function valeursCarte(d, lieux, y = null) {
  const nb = colonnesNombres(d); if (!nb.length) return null; let best = null;
  d.types.forEach((t, c) => { if (t !== 'texte') return; const m = lieux.meilleure(d.lignes.map((l) => l[c])); if (m && m.trouves >= 3 && m.part >= 0.5 && (!best || m.trouves > best.trouves)) best = { ...m, colNom: c }; });
  if (!best) return null;
  const colVal = y !== null && nb.includes(y) ? y : nb[0]; const valeurs = new Map(); const inconnus = [];
  for (const l of d.lignes) { const z = lieux.trouver(l[best.colNom], best.carte); if (!z) { if (l[best.colNom] && !/^(sous )?(total|ensemble|somme)\b/.test(cle(l[best.colNom]))) inconnus.push(l[best.colNom]); } else if (typeof l[colVal] === 'number' && !valeurs.has(z.nom)) valeurs.set(z.nom, l[colVal]); }
  return { carte: best.carte, colNom: best.colNom, colVal, valeurs, inconnus };
}
export function classes(vals, n = 5) {
  const v = [...new Set(vals)].sort((a, b) => a - b); const k = Math.min(n, v.length);
  const bornes = Array.from({ length: k }, (_, i) => v[Math.floor((i * v.length) / k)]);
  const f = (x) => { let i = 0; while (i < k - 1 && x >= bornes[i + 1]) i++; return i; };
  f.bornes = bornes.map((b, i) => [b, v[(i + 1 < k ? Math.floor(((i + 1) * v.length) / k) : v.length) - 1]]); return f;
}
export function chemins(zones, L, H) {
  const pts = zones.flatMap((z) => z.p.flat(2)); const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys); const f = Math.cos(((y0 + y1) / 2) * (Math.PI / 180));
  const e = Math.min(L / ((x1 - x0) * f), H / (y1 - y0)); const px = ([x, y]) => `${((x - x0) * f * e).toFixed(1)} ${((y1 - y) * e).toFixed(1)}`;
  return { l: (x1 - x0) * f * e, h: (y1 - y0) * e, zones: zones.map((z) => ({ nom: z.nom, d: z.p.map((p) => p.map((r) => `M${r.map(px).join('L')}Z`).join('')).join('') })) };
}

// Choix de la forme et mise en série. Le dessin est dans panel/dessins.js.
import { cle } from './texte.js';
const TOTAL = /^(sous )?(total|ensemble|somme)\b/;
const annee = (v) => /^(1[89]|20)\d\d$/.test(String(v ?? '').trim()); const jour = (v) => /^\d{4}-\d{2}(-\d{2})?$/.test(String(v ?? '').trim());

export function graduations(min, max, n = 5) {
  if (min === max) { const e = Math.abs(min) || 1; min -= e / 2; max += e / 2; }
  const brut = (max - min) / n; const p = 10 ** Math.floor(Math.log10(brut)); const pas = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut * 0.999);
  const r = []; for (let i = Math.floor(min / pas); i <= Math.ceil(max / pas - 1e-9); i++) r.push(+(i * pas).toPrecision(12)); return r;
}
export const colonnesNombres = (d) => d.types.map((t, i) => i).filter((i) => d.types[i] === 'nombre');
const temporelle = (d, c) => { const v = d.lignes.map((l) => l[c]).filter((x) => x !== null && x !== ''); return v.length > 1 && (v.every(annee) || v.every(jour)); };
export function choisirForme(d) {
  const temps = d.types.findIndex((_, c) => temporelle(d, c)); const nb = colonnesNombres(d).filter((c) => c !== temps);
  if (!nb.length || !d.lignes.length) return null;
  if (temps >= 0) return { forme: 'courbe', x: temps, y: nb[0] };
  return { forme: 'barres', x: Math.max(0, d.types.indexOf('texte')), y: nb[0] };
}
export function serieGraphique(d, { forme, x, y }, max = 20) {
  let points = d.lignes.map((l) => ({ x: String(l[x] ?? ''), y: l[y] })).filter((p) => typeof p.y === 'number' && p.x && !TOTAL.test(cle(p.x)));
  if (forme === 'courbe') points.sort((a, b) => a.x.localeCompare(b.x)); else points.sort((a, b) => b.y - a.y);
  const total = points.length; if (forme === 'barres') points = points.slice(0, max);
  return { points, total, nomX: d.entetes[x], nomY: d.entetes[y] };
}

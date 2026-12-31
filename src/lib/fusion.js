// Réunir des tableaux : les empiler (mêmes colonnes) ou les croiser (une colonne commune).
import { convertir } from './nombres.js';
import { cle } from './texte.js';

export function empiler(liste) {
  const cols = new Map();
  for (const { t } of liste) for (const e of t.entetes) if (!cols.has(cle(e) || e)) cols.set(cle(e) || e, e);
  const noms = [...cols.keys()]; const source = cols.has('source') ? 'Source Lola' : 'Source';
  return {
    entetes: [...cols.values(), source],
    lignes: liste.flatMap(({ t, source: s }) => { const pos = noms.map((k) => t.entetes.findIndex((e) => (cle(e) || e) === k)); return t.lignes.map((l) => [...pos.map((p) => (p < 0 ? '' : l[p] ?? '')), s]); }),
  };
}
const cleur = (lieux) => (v) => (lieux && lieux.trouver(v) ? cle(lieux.trouver(v).nom) : cle(v));

export function colonnesCommunes(a, b, lieux = null) {
  const k = cleur(lieux); const r = [];
  const vals = (t) => t.entetes.map((_, c) => new Set(t.lignes.map((l) => k(l[c])).filter(Boolean)));
  const va = vals(a); const vb = vals(b); const ta = convertir(a.lignes, a.entetes.length).types; const tb = convertir(b.lignes, b.entetes.length).types;
  va.forEach((x, i) => vb.forEach((y, j) => {
    const communs = [...x].filter((v) => y.has(v)).length; const part = communs / Math.max(1, Math.min(x.size, y.size)); const memeNom = cle(a.entetes[i]) === cle(b.entetes[j]);
    if (communs && part >= (ta[i] === 'nombre' || tb[j] === 'nombre' ? (memeNom ? 0.3 : 2) : 0.3)) r.push({ a: i, b: j, communs, part, score: part + (memeNom ? 0.3 : 0) + communs / 1e4 });
  }));
  return r.sort((x, y) => y.score - x.score);
}
/** garder : gauche | commun | tout */
export function croiser(a, b, ia, ib, garder = 'gauche', lieux = null) {
  const k = cleur(lieux); const autres = b.entetes.map((_, c) => c).filter((c) => c !== ib);
  const index = Map.groupBy(b.lignes, (l) => k(l[ib])); const pris = new Set(); const sansPaireA = []; const lignes = [];
  for (const l of a.lignes) {
    const m = k(l[ia]) ? index.get(k(l[ia])) : null;
    if (m) { pris.add(k(l[ia])); for (const x of m) { if (lignes.length >= 200000) throw new Error('Trop de correspondances : la colonne choisie se répète des deux côtés.'); lignes.push([...l, ...autres.map((c) => x[c] ?? '')]); } } else { sansPaireA.push(l[ia]); if (garder !== 'commun') lignes.push([...l, ...autres.map(() => '')]); }
  }
  const seuls = b.lignes.filter((l) => !pris.has(k(l[ib])));
  if (garder === 'tout') for (const l of seuls) lignes.push([...a.entetes.map((_, c) => (c === ia ? l[ib] : '')), ...autres.map((c) => l[c] ?? '')]);
  return { t: { entetes: [...a.entetes, ...autres.map((c) => (a.entetes.includes(b.entetes[c]) ? `${b.entetes[c]} (2)` : b.entetes[c]))], lignes }, sansPaireA, sansPaireB: seuls.map((l) => l[ib]), repetees: [...index].filter(([x, l]) => x && l.length > 1).map(([, l]) => l[0][ib]) };
}

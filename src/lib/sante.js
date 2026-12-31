// Bulletin de santé : ce qui mérite un coup d'œil avant d'utiliser un tableau.
import { convertir, MANQUANT, net } from './nombres.js';
import { cle, nombreFr } from './texte.js';

const TOTAL = /^(sous )?(total|totaux|ensemble|somme|grand total|sum)\b/;
const quantile = (v, q) => { const i = (v.length - 1) * q; const b = Math.floor(i); return v[b] + (v[Math.min(b + 1, v.length - 1)] - v[b]) * (i - b); };
const decimales = (vals) => Math.max(0, ...vals.map((v) => (String(v).split('.')[1] || '').length));
const vide = (v) => MANQUANT.test(net(v));

export function bulletin(t, mode = 'auto') {
  const n = t.entetes.length;
  const { lignes, types, ambigues } = convertir(t.lignes, n, mode);
  const nom = (c) => t.entetes[c] || `colonne ${c + 1}`;
  const constats = [];
  const dire = (niveau, genre, titre, detail, cellules = []) => constats.push({ niveau, genre, titre, detail, cellules });
  const estTotal = t.lignes.map((l) => TOTAL.test(cle(l.find((x) => net(x)))));
  const corps = lignes.map((_, i) => i).filter((i) => !estTotal[i]);

  const colonnes = t.entetes.map((_, c) => {
    const pleins = t.lignes.filter((l) => !vide(l[c])).length;
    const r = { nom: nom(c), type: types[c], manquants: t.lignes.length - pleins, distincts: new Set(t.lignes.map((l) => net(l[c])).filter(Boolean)).size };
    if (types[c] === 'nombre') {
      const v = corps.map((i) => lignes[i][c]).filter((x) => x !== null).sort((a, b) => a - b);
      if (v.length) Object.assign(r, { min: v[0], max: v.at(-1), moyenne: v.reduce((a, b) => a + b, 0) / v.length, mediane: quantile(v, 0.5) });
    }
    return r;
  });

  // Totaux de lignes. Un écart énorme veut dire que la ligne n'est pas une somme (moyenne, densité) : on se tait.
  estTotal.forEach((oui, i) => {
    if (!oui) return;
    const debut = t.lignes.findLastIndex((_, k) => k < i && estTotal[k] && /^sous /.test(cle(t.lignes[i].find((x) => net(x))))) + 1;
    types.forEach((ty, c) => {
      const v = lignes[i][c]; const parts = corps.filter((k) => k < i && k >= debut).map((k) => lignes[k][c]);
      if (ty !== 'nombre' || v === null || parts.length < 2 || parts.includes(null)) return;
      const s = parts.reduce((a, b) => a + b, 0); const d = decimales([v, ...parts]);
      const ecart = Math.abs(s - v);
      if (ecart > (parts.length / 2) * 10 ** -d + 1e-9 && ecart <= Math.abs(s) * 0.25) dire('grave', 'total', `Total à vérifier : ${nom(c)}`, `Le tableau affiche ${nombreFr(v)}, la somme des lignes donne ${nombreFr(+s.toFixed(d))}.`, [[i, c]]);
    });
  });
  // Totaux de colonnes : seulement si la moitié des lignes au moins confirme que c'est bien une somme.
  t.entetes.forEach((e, c) => {
    if (types[c] !== 'nombre' || !TOTAL.test(cle(e))) return;
    const autres = types.map((x, k) => k).filter((k) => k !== c && types[k] === 'nombre' && !TOTAL.test(cle(t.entetes[k])));
    if (autres.length < 2) return;
    const tests = lignes.map((l, i) => ({ i, v: l[c], p: autres.map((k) => l[k]) })).filter((x) => x.v !== null && !x.p.includes(null))
      .map((x) => ({ ...x, s: x.p.reduce((a, b) => a + b, 0), d: decimales([x.v, ...x.p]) })).map((x) => ({ ...x, ok: Math.abs(x.s - x.v) <= (autres.length / 2) * 10 ** -x.d + 1e-9 }));
    // Si la moitié des lignes tombe juste à l'unité, un écart de 1 n'est pas un arrondi.
    const juste = (x) => Math.abs(x.s - x.v) < 1e-9;
    const faux = tests.filter((x) => (tests.filter(juste).length * 2 > tests.length ? !juste(x) : !x.ok));
    if (faux.length && faux.length * 2 < tests.length) dire('grave', 'total', `Total à vérifier : ${nom(c)}`, faux.slice(0, 3).map((x) => `Ligne ${x.i + 1} : ${nombreFr(x.v)} affiché, ${nombreFr(+x.s.toFixed(x.d))} calculé.`).join(' '), faux.map((x) => [x.i, c]));
  });
  // Lignes en double
  const vues = new Map(); const doubles = [];
  t.lignes.forEach((l, i) => { const k = JSON.stringify(l.map(net)); if (vues.has(k)) doubles.push([i, vues.get(k)]); else vues.set(k, i); });
  if (doubles.length) dire('attention', 'doublon', `${doubles.length} ${doubles.length > 1 ? 'lignes en double' : 'ligne en double'}`, doubles.slice(0, 3).map(([i, j]) => `La ligne ${i + 1} répète la ligne ${j + 1}.`).join(' '), doubles.flatMap(([i]) => t.entetes.map((_, c) => [i, c])));
  // Valeurs aberrantes : 3 écarts interquartiles, à partir de 8 valeurs.
  types.forEach((ty, c) => {
    if (ty !== 'nombre') return;
    const v = corps.map((i) => lignes[i][c]).filter((x) => x !== null).sort((a, b) => a - b);
    if (v.length < 8) return;
    const q1 = quantile(v, 0.25); const q3 = quantile(v, 0.75); const e = q3 - q1;
    if (!e) return;
    const hors = corps.filter((i) => lignes[i][c] !== null && (lignes[i][c] < q1 - 3 * e || lignes[i][c] > q3 + 3 * e));
    if (hors.length && hors.length <= v.length * 0.1) dire('attention', 'aberrante', `Valeur inhabituelle : ${nom(c)}`, `${hors.slice(0, 3).map((i) => `ligne ${i + 1} : ${nombreFr(lignes[i][c])}`).join(', ')}. La plupart des valeurs vont de ${nombreFr(q1)} à ${nombreFr(q3)}.`, hors.map((i) => [i, c]));
  });
  // Colonnes presque numériques
  types.forEach((ty, c) => {
    if (ty === 'nombre' || ambigues.includes(c)) return;
    const pleins = t.lignes.map((l, i) => i).filter((i) => !vide(t.lignes[i][c]));
    const intrus = pleins.filter((i) => !/^[+-]?\d[\d\s.,\u00a0\u202f]*$/.test(net(t.lignes[i][c])));
    if (pleins.length >= 5 && intrus.length && intrus.length <= pleins.length * 0.3) dire('attention', 'melange', `Texte parmi des nombres : ${nom(c)}`, `${intrus.slice(0, 3).map((i) => `ligne ${i + 1} : « ${net(t.lignes[i][c])} »`).join(', ')}. La colonne reste en texte.`, intrus.map((i) => [i, c]));
  });
  if (ambigues.length) dire('attention', 'ambigu', 'Format de nombre incertain', `${ambigues.map(nom).join(', ')} : précise si la virgule sépare les milliers ou les décimales.`);
  const trous = t.lignes.flatMap((l, i) => t.entetes.map((_, c) => [i, c]).filter(([, c]) => vide(l[c])));
  if (trous.length) dire('info', 'manquant', `${trous.length} ${trous.length > 1 ? 'valeurs manquantes' : 'valeur manquante'}`, colonnes.filter((x) => x.manquants).slice(0, 4).map((x) => `${x.nom} : ${x.manquants} sur ${t.lignes.length}`).join(', ') + '.', trous);
  return { constats, colonnes };
}

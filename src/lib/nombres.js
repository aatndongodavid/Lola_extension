// Conversion prudente des nombres : une colonne ambiguë reste en texte.
const ESP = '[ \\u00a0\\u202f\\u2009]';
const G = '[1-9]\\d{0,2}';
const VIRGULE = new RegExp(`^[+-]?(?:\\d+|${G}(?:${ESP}\\d{3})+|${G}(?:\\.\\d{3})+)(?:,\\d+)?$`);
const POINT = new RegExp(`^[+-]?(?:\\d+|${G}(?:${ESP}\\d{3})+|${G}(?:,\\d{3})+)(?:\\.\\d+)?$`);
export const MANQUANT = /^(?:|-|–|—|\.\.|…|n\/?a|n\.?d\.?|nan)$/i;

export const net = (s) => String(s ?? '').trim().replace(/\u2212/g, '-');

function lire(brut, mode) {
  const s = net(brut);
  if (/^[+-]?0\d/.test(s)) return null; // code postal, identifiant, téléphone
  if (s.replace(/\D/g, '').length > 15) return null; // au-delà, perte de précision
  if (!(mode === 'virgule' ? VIRGULE : POINT).test(s)) return null;
  const sansEsp = s.replace(/[ \u00a0\u202f\u2009]/g, '');
  return Number(mode === 'virgule' ? sansEsp.replace(/\./g, '').replace(',', '.') : sansEsp.replace(/,/g, ''));
}

function analyser(vals) {
  const pleins = vals.filter((v) => !MANQUANT.test(net(v)));
  if (!pleins.length) return 'texte';
  const v = pleins.map((x) => lire(x, 'virgule'));
  const p = pleins.map((x) => lire(x, 'point'));
  const okV = v.every((x) => x !== null);
  const okP = p.every((x) => x !== null);
  if (okV && okP) return v.every((x, i) => x === p[i]) ? 'entier' : 'ambigu';
  return okV ? 'virgule' : okP ? 'point' : 'texte';
}

/** mode : auto | virgule | point | texte. Renvoie { lignes, types, ambigues }. */
export function convertir(lignes, nbCol, mode = 'auto') {
  const cols = Array.from({ length: nbCol }, (_, c) => analyser(lignes.map((l) => l[c])));
  const vus = new Set(cols.filter((t) => t === 'virgule' || t === 'point'));
  const indice = vus.size === 1 ? [...vus][0] : null; // convention du reste du tableau
  const ambigues = [];
  const formats = cols.map((t, c) => {
    if (mode === 'texte' || t === 'texte') return null;
    if (mode !== 'auto') return t === 'entier' || t === 'ambigu' || t === mode ? mode : null;
    if (t === 'ambigu') {
      if (indice) return indice;
      ambigues.push(c);
      return null;
    }
    return t === 'entier' ? 'point' : t;
  });
  return {
    types: formats.map((f) => (f ? 'nombre' : 'texte')),
    ambigues,
    lignes: lignes.map((l) =>
      formats.map((f, c) => (!f ? String(l[c] ?? '') : MANQUANT.test(net(l[c])) ? null : lire(l[c], f)))),
  };
}

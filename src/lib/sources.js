// Détecteur de sources : compare un chiffre cité aux tableaux gardés et aux pages liées. Sans IA, donc prudent.
import { preparer } from './exports.js';
import { cle, plat, uneLigne } from './texte.js';

const VIDES = new Set('avec dans pour plus moins sont etait etaient cette leur leurs entre selon environ pres comme mais aussi tous toutes tout elle elles nous vous ils chez sans sous depuis that this with from were have been than more less about which their million millions milliard milliards mille cent'.split(' '));
export const motsCles = (s) => [...new Set(cle(s).split(' ').filter((m) => m.length > 3 && !VIDES.has(m) && !/\d/.test(m)).map((m) => m.replace(/(aux|s|x)$/, '').slice(0, 8)))];
const communs = (mots, texte) => { const t = ` ${cle(texte)}`; return mots.filter((m) => t.includes(` ${m}`)).length; };
const MULT = { mille: 1e3, thousand: 1e3, million: 1e6, millions: 1e6, milliard: 1e9, milliards: 1e9, billion: 1e9 };

/** Nombres cités dans une phrase. Les années seules sont laissées de côté. */
export function chiffres(s) {
  const r = [];
  for (const m of plat(s).matchAll(/(?<![\p{L}\d.,])[-−]?(\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d{1,3}(?:,\d{3}){2,}|\d+(?:[.,]\d+)?)[ \u00a0\u202f]*(%|pour cent|percent|mille|thousand|millions?|milliards?|billion)?(?!\p{L})/gu)) {
    const brut = m[1].replace(/[ \u00a0\u202f]/g, '');
    const n = Number(/,\d{3},/.test(brut) ? brut.replace(/,/g, '') : brut.replace(',', '.'));
    const pct = /%|cent/.test(m[2] || '');
    if (!m[2] && /^(19|20)\d\d$/.test(m[1])) continue;
    r.push({ valeur: n * (MULT[m[2]] || 1), unite: pct ? '%' : '', texte: m[0].trim() });
  }
  return r;
}
export const echelle = (s) => (/millier|thousand|'000/.test(plat(s)) ? 1e3 : /million/.test(plat(s)) ? 1e6 : /milliard|billion/.test(plat(s)) ? 1e9 : 1);
const accord = (a, b) => { const e = Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-12); return e <= 0.005 ? 'exact' : e <= 0.15 ? 'proche' : ''; };

export function chercherSources(phrase, elements) {
  const nb = chiffres(phrase); const mots = motsCles(phrase);
  if (!nb.length || !mots.length) return [];
  const min = Math.min(2, mots.length); const out = [];
  for (const e of elements) {
    if (!e.donnees) {
      const t = [e.texte, e.note, ...Object.values(e.lecture || {})].filter(Boolean).join('. ');
      const x = t && extraitAutour(t, phrase); if (x) out.push({ element: e, ligne: null, col: null, ...x });
      continue;
    }
    const d = preparer(e.donnees, e.options); const titre = `${e.provenance.titreTableau || ''} ${e.provenance.titre || ''}`;
    let mieux = null;
    d.lignes.forEach((l, i) => {
      const labels = l.filter((v) => typeof v === 'string').join(' ');
      l.forEach((v, c) => {
        if (typeof v !== 'number') return;
        const ctx = `${labels} ${d.entetes[c]}`;
        for (const n of nb) {
          if (n.unite && !/%|taux|part|proportion|pourcent|rate|share/.test(plat(`${d.entetes[c]} ${titre}`))) continue;
          const val = v * (n.unite ? 1 : echelle(`${d.entetes[c]} ${titre}`)); const a = accord(n.valeur, val);
          const score = communs(mots, `${ctx} ${titre}`);
          if (!a || score < min || !communs(mots, ctx)) continue;
          const p = score + (a === 'exact' ? 10 : 0);
          if (!mieux || p > mieux.p) mieux = { element: e, ligne: i, col: c, valeur: val, cite: n.valeur, accord: a, extrait: `${labels} · ${d.entetes[c]}`, p };
        }
      });
    });
    if (mieux) out.push(mieux);
  }
  return out.sort((a, b) => (a.accord === b.accord ? 0 : a.accord === 'exact' ? -1 : 1));
}
export function extraitAutour(texte, phrase) {
  const nb = chiffres(phrase); const mots = motsCles(phrase); let mieux = null;
  for (const s of String(texte).split(/(?<=[.!?])\s+(?=\p{Lu})|\n+/u)) {
    const score = communs(mots, s); if (score < Math.min(2, mots.length) || !score) continue;
    for (const x of chiffres(s)) for (const n of nb) {
      const a = x.unite === n.unite && accord(n.valeur, x.valeur);
      if (a && (!mieux || score + (a === 'exact' ? 10 : 0) > mieux.p)) mieux = { extrait: uneLigne(s).slice(0, 400), valeur: x.valeur, cite: n.valeur, accord: a, p: score + (a === 'exact' ? 10 : 0) };
    }
  }
  return mieux;
}

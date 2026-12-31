// Réconciliateur : la même mesure pour le même lieu, vue par plusieurs sources.
import { preparer } from './exports.js';
import { echelle, motsCles } from './sources.js';
import { cle, plat, nombreFr } from './texte.js';
import { lireDate } from './provenance.js';

const an = (s) => /(?<!\d)(1[89]|20)\d\d(?!\d)/.exec(s || '')?.[0] || '';
const PERIMETRES = [['agglomération', /agglomer|metropol|urban area/], ['ville ou commune', /\bville|commune|\bcity|\btown|municip/], ['département', /departement|district/], ['région', /region|province/], ['zone urbaine', /urbain|urban/], ['zone rurale', /rural/], ['estimation', /estim|projection|project/], ['recensement', /recens|census/]];

export function reconcilier(sujet, elements, mesure = '', lieux = null) {
  const nomme = (s) => lieux?.trouver(s)?.nom; const vise = cle(sujet); const officiel = nomme(sujet);
  const mots = motsCles(mesure); const valeurs = [];
  for (const e of elements) {
    if (!e.donnees) continue;
    const p = e.provenance; const d = preparer(e.donnees, e.options); const titre = `${p.titreTableau || ''} ${p.titre || ''}`;
    const colAn = d.entetes.findIndex((h) => /^(annee|year|date|periode)\b/.test(cle(h)));
    d.lignes.forEach((l, ligne) => {
      if (!l.some((v) => typeof v === 'string' && v && (cle(v) === vise || (officiel && nomme(v) === officiel)))) return;
      l.forEach((v, col) => {
        if (typeof v !== 'number' || col === colAn) return;
        const h = d.entetes[col]; const ctx = ` ${cle(`${h} ${titre}`)}`;
        if (mots.length && !mots.every((m) => ctx.includes(` ${m}`))) return;
        const k = echelle(h);
        valeurs.push({ element: e, ligne, col, colonne: h, valeur: v * k, echelle: k, annee: an(h) || (colAn >= 0 && an(String(l[colAn]))) || an(titre) || lireDate(p.publie)?.annee || '', source: p.site || p.titre, perimetre: PERIMETRES.filter(([, r]) => r.test(plat(`${h} ${titre} ${d.entetes[0]}`))).map(([n]) => n) });
      });
    });
  }
  if (valeurs.length < 2) return { valeurs, ecart: 0, pistes: [] };
  const v = valeurs.map((x) => x.valeur); const min = Math.min(...v); const max = Math.max(...v); const pistes = [];
  const uniques = (f) => [...new Set(valeurs.map(f).filter(Boolean))];
  if (max !== min) {
    const annees = uniques((x) => x.annee).sort();
    if (annees.length > 1) pistes.push(`L’année n’est pas la même (${annees.join(', ')}).`);
    else if (valeurs.some((x) => !x.annee)) pistes.push('L’année manque dans au moins une source : vérifie-la.');
    const per = uniques((x) => x.perimetre.join(' et '));
    if (per.length > 1) pistes.push(`Le périmètre ou la définition semble différent (${per.join(' ; ')}).`);
    if (uniques((x) => x.echelle).length > 1) pistes.push('Une source compte en milliers ou en millions : les valeurs ont été ramenées à la même unité.');
    if (min > 0) for (const f of [1000, 1e6]) if (Math.abs(max / min / f - 1) < 0.2) pistes.push(`Le rapport est proche de ${nombreFr(f)} : l’unité est peut-être mal indiquée.`);
    if (!pistes.length) pistes.push('Rien dans les titres n’explique l’écart : compare les définitions dans les deux sources.');
  }
  return { valeurs, ecart: min ? (max - min) / Math.abs(min) : 0, pistes };
}

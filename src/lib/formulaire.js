// Association des colonnes d'un tableau aux champs d'un formulaire.
import { cle } from './texte.js';
const INTERDITS = /password|hidden|submit|button|file|image|reset/; const SENSIBLE = /mot de passe|password|cvv|cvc|carte bancaire|card number|numero de carte|\biban\b|\bpin\b/;
export const permis = (c) => !INTERDITS.test(c.type || '') && !SENSIBLE.test(cle(`${c.label} ${c.nom}`));
const ALIAS = [['email', 'e mail', 'mail', 'courriel'], ['telephone', 'tel', 'phone', 'mobile'], ['nom', 'last name', 'lastname', 'surname'], ['prenom', 'first name', 'firstname'], ['ville', 'city'], ['adresse', 'address'], ['pays', 'country'], ['entreprise', 'societe', 'company'], ['date de naissance', 'birthdate', 'birthday']];
const formes = (s) => { const k = cle(s); const a = ALIAS.find((l) => l.includes(k)); return a || [k]; };
/** Renvoie { indice du champ: indice de la colonne }. */
export function apparier(entetes, champs) {
  const paires = [];
  for (const c of champs.filter(permis)) entetes.forEach((e, col) => {
    let score = 0; for (const f of formes(e)) for (const n of [c.label, c.nom, c.id].map((x) => cle(String(x || '').replace(/([a-z])([A-Z])/g, '$1 $2'))).filter(Boolean)) score = Math.max(score, n === f ? 3 : f.length > 2 && ` ${n} `.includes(` ${f} `) ? 2 - Math.min(0.9, (n.length - f.length) / 100) : 0);
    if (score) paires.push({ i: c.i, col, score });
  });
  const r = {}; const pris = new Set(); for (const p of paires.sort((a, b) => b.score - a.score)) if (!(p.i in r) && !pris.has(p.col)) { r[p.i] = p.col; pris.add(p.col); } return r;
}

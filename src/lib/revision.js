// Cartes de révision : phrases à trou, définitions, répétition espacée.
import { uneLigne } from './texte.js';
import { versCsv } from './exports.js';
export function trous(texte) {
  return String(texte).split(/(?<=[.!?])\s+/).map(uneLigne).filter((p) => p.length > 12).map((p) => {
    const def = /^((?:La|Le|Les|L[’']|Un|Une)\s?[\p{L}\s’'-]{2,50}?) (?:est|sont|désigne|signifie) ((?:la |le |les |l[’']|un |une |des )[^.]+)[.]?$/u.exec(p);
    if (def) return { question: `Qu’est-ce que ${def[1][0].toLowerCase()}${def[1].slice(1)} ?`, reponse: def[2] };
    const n = /(?<![\p{L}\d])\d[\d\s\u00a0\u202f.,]*\d(?:\s?%)?|(?<![\p{L}\d])\d(?:\s?%)?/u.exec(p);
    return n ? { question: `${p.slice(0, n.index)}…${p.slice(n.index + n[0].length)}`, reponse: n[0].trim() } : { question: '', reponse: p };
  });
}
const JOURS = [1, 2, 4, 8, 16];
export function noterCarte(c, su, maintenant = new Date()) {
  const niveau = su ? Math.min(5, (c.niveau || 1) + 1) : 1; const d = new Date(maintenant); d.setDate(d.getDate() + JOURS[niveau - 1]);
  return { niveau, prochaine: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
}
const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
export const versAnki = (cartes) => cartes.map((c) => `${html(c.question)}\t${html(c.reponse)}\n`).join('');
const sur = (s) => (/^[=+@-]/.test(s) ? `'${s}` : s); // un tableur ne doit pas l'exécuter comme formule
export const versCsvQuiz = (cartes) => versCsv({ entetes: ['question', 'reponse', 'source'], lignes: cartes.map((c) => [sur(c.question), sur(c.reponse), sur(c.lien || '')]) });

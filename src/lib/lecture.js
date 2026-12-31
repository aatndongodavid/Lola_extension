// Fiche de lecture : des phrases de l'article proposées comme point de départ, jamais inventées.
import { plat, uneLigne } from './texte.js';
const INDICES = {
  objectif: /\b(vise a|a pour (but|objectif)|objectif|cherche a|cet article (examine|analyse|etudie)|cette etude (examine|analyse|porte)|aims? to|the (aim|purpose|objective) of|this (paper|study|article) (examines?|investigates?|explores?|analy[sz]es?|presents?)|we (investigate|examine|propose))\b/,
  methode: /\b(nous avons (enquete|mene|collecte|utilise|interroge|realise|analyse)|enquete aupres|echantillon de|entretiens?|methode|methodologie|questionnaire|regression|donnees (proviennent|issues)|we (used|conducted|collected|surveyed|interviewed|estimated)|data (were|was) (collected|obtained)|sample of|using (a|an|data)|method)\b/,
  resultats: /\b(resultats? (montrent|indiquent|revelent|suggerent)|nous (montrons|trouvons|constatons)|on observe|il ressort|results? (show|indicate|suggest|reveal)|we (find|found|show)|findings)\b/,
  limites: /\b(limite[se]?|toutefois|cependant|biais|ne permet pas|prudence|limitations?|however|caution|further research|recherches? (futures?|ulterieures?))\b/,
};
export function proposerLecture(texte, max = 2) {
  const phrases = String(texte).replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[\p{Lu}«"])/u).map(uneLigne).filter((p) => p.length > 25 && p.length < 600).slice(0, 3000);
  const pris = new Set(); const r = {};
  for (const [k, re] of Object.entries(INDICES)) { const s = phrases.filter((p) => !pris.has(p) && re.test(plat(p))).slice(0, max); s.forEach((p) => pris.add(p)); r[k] = s.join(' '); }
  return r;
}

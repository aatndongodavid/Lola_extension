// Noms de lieux : un même endroit écrit de plusieurs façons, en français ou en anglais.
import { cle } from './texte.js';
const coeur = (s) => cle(s).replace(/^(the|la|le|les) /, '').replace(/^(region|province|republique) (de la |de l |du |des |de |d )?/, '').replace(/ (region|province)$/, '');

export function indexLieux({ cartes }) {
  const index = {};
  for (const [id, c] of Object.entries(cartes)) {
    index[id] = new Map();
    for (const z of c.zones) for (const n of [z.nom, ...z.noms]) for (const k of [cle(n), coeur(n)]) if (k && !index[id].has(k)) index[id].set(k, { nom: z.nom, carte: id });
  }
  const dans = (id, s) => index[id]?.get(cle(s)) || index[id]?.get(coeur(s)) || null;
  const trouver = (s, id) => (id ? dans(id, s) : Object.keys(index).map((x) => dans(x, s)).find(Boolean) || null);
  /** Carte qui reconnaît le mieux une liste de noms : { carte, part }. */
  const meilleure = (noms) => {
    const n = [...new Set(noms.filter(Boolean))];
    return Object.keys(index).map((carte) => ({ carte, trouves: n.filter((x) => dans(carte, x)).length })).map((x) => ({ ...x, part: n.length ? x.trouves / n.length : 0 })).sort((a, b) => b.trouves - a.trouves)[0];
  };
  return { trouver, meilleure };
}

import { preparer } from './exports.js';
import { chiffres } from './sources.js';
import { net } from './nombres.js';
// Codes de preuve : un code court par élément, une référence de cellule comme dans l'export Excel.
const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // sans I, L, O, U
function melange(s) { // cyrb53
  let a = 0xdeadbeef; let b = 0x41c6ce57;
  for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
export function codePreuve(id) { let n = melange(String(id)); let s = ''; for (let i = 0; i < 8; i++) { s = A[n % 32] + s; n = Math.floor(n / 32); } return `LOLA-${s}`; }
const lettres = (n) => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
/** Première ligne de données = ligne 2, comme dans Excel. */
export const celluleRef = (ligne, col) => `${lettres(col)}${ligne + 2}`;
export function lireCode(texte) {
  const m = /LOLA-([0-9A-HJKMNP-TV-Z]{8})(?::([A-Z]{1,3})(\d{1,7}))?/i.exec(texte || '');
  if (!m) return null;
  const col = m[2] ? [...m[2].toUpperCase()].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1 : null;
  return { code: `LOLA-${m[1].toUpperCase()}`, ligne: m[3] ? Number(m[3]) - 2 : null, col };
}
export const referencer = (valeur, code, ligne, col) => `${valeur} [${code}:${celluleRef(ligne, col)}]`;
export const parCode = (elements, code) => elements.find((e) => [e.id, ...(e.alias || [])].some((id) => codePreuve(id) === code)) || null;

/** Relit tous les codes d'un texte. etat : exact | different | source (code sans cellule) | absente | inconnu */
export function verifierTexte(texte, elements) {
  return [...String(texte).matchAll(/LOLA-[0-9A-HJKMNP-TV-Z]{8}(?::[A-Z]{1,3}\d{1,7})?/gi)].map((m) => {
    const ref = lireCode(m[0]); const element = parCode(elements, ref.code); const avant = texte.slice(Math.max(0, m.index - 60), m.index).replace(/[[(\s]+$/, '');
    const r = { ref: m[0].toUpperCase(), ...ref, element, contexte: avant.slice(-50).trim() };
    if (!element) return { ...r, etat: 'inconnu' };
    if (ref.col === null || !element.donnees) return { ...r, etat: 'source' };
    const v = preparer(element.donnees, element.options).lignes[ref.ligne]?.[ref.col];
    if (v === undefined || v === null) return { ...r, etat: 'absente' };
    const n = chiffres(avant).at(-1); const ok = typeof v === 'number' ? !!n && (Math.abs(n.valeur - v) <= Math.abs(v) * 1e-9 || avant.endsWith(String(v))) : avant.endsWith(net(v));
    return { ...r, attendu: v, etat: ok ? 'exact' : 'different' };
  });
}

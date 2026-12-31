// Petits outils de texte partagés.
export const plat = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Clé de comparaison : sans accents, ponctuation ni espaces en trop. */
export const cle = (s) => plat(s).replace(/[’'`\-–—_./,;:()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
export const uneLigne = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const nombreFr = (n) => n.toLocaleString('fr', { maximumFractionDigits: 12 });
export const pluriel = (n, s, p = `${s}s`) => `${n.toLocaleString('fr')} ${n > 1 ? p : s}`;
export const echapper = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function sha256(contenu) {
  const o = typeof contenu === 'string' ? new TextEncoder().encode(contenu) : contenu;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', o))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Copie témoin à afficher ou à exporter. Elle peut venir d'un fichier reçu : la politique placée en tête bloque tout script. */
export const temoinSur = (html) => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">${String(html).replace(/^\s*<!doctype[^>]*>/i, '').replace(/<meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh[^>]*>/gi, '')}`;

// Fiche modèle : des images clés minutées et un brief, sans le fichier vidéo.
import { nettoyerUrl, apa } from './provenance.js';
import { estYoutube } from './video.js';

/** Une même vidéo doit donner la même adresse, quel que soit le minutage ou la playlist. */
export function urlVideo(u) {
  if (estYoutube(u)) {
    const x = new URL(u);
    const id = x.searchParams.get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(x.pathname) || [])[1];
    if (id) return `https://www.youtube.com/watch?v=${id}`;
  }
  return nettoyerUrl(u).split('#')[0];
}
/** Adresse à confier au compagnon : la page de la vidéo, ou rien quand il n'y en a pas de précise. */
export function lienCompagnon({ statut, page }) {
  if (!['youtube', 'flux'].includes(statut) || !/^https?:/.test(page || '')) return '';
  if (statut === 'flux') return page.split('#')[0];
  const u = urlVideo(page); return /[?&]v=[\w-]+$/.test(u) && u.startsWith('https://www.youtube.com/watch') ? u : '';
}
export const titreVideo = (t) => String(t || '').replace(/^\(\d+\+?\)\s*/, '').replace(/\s+-\s+YouTube$/, '').trim() || 'Vidéo';

export function duree(s) {
  s = Math.floor(s); const m = Math.floor(s / 60) % 60; const r = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
export function minutage(t) { const d = Math.round(t * 10); return `${duree(Math.floor(d / 10))},${d % 10}`; }
const sec = (n) => `${n.toLocaleString('fr', { maximumFractionDigits: 1 })} s`;

/** Plans triés, avec l'écart jusqu'au suivant. */
export function plansTries(plans) {
  const p = [...plans].sort((a, b) => a.t - b.t);
  return p.map((x, i) => ({ ...x, ecart: i < p.length - 1 ? Math.round((p[i + 1].t - x.t) * 10) / 10 : null, fichier: `images/${String(i + 1).padStart(2, '0')}-${minutage(x.t).replace(/[:,]/g, '-')}.jpg` }));
}
export function rythme(plans) {
  const e = plansTries(plans).map((p) => p.ecart).filter((x) => x !== null);
  return e.length ? { moyen: e.reduce((a, b) => a + b, 0) / e.length, min: Math.min(...e), max: Math.max(...e) } : null;
}
export const texteRythme = (plans) => { const r = rythme(plans); return r ? `${sec(r.moyen)} en moyenne entre deux captures (de ${sec(r.min)} à ${sec(r.max)})` : ''; };

const ligne = (s) => String(s || '').replace(/\s+/g, ' ').trim();
export function brief(e) {
  const p = e.provenance; const plans = plansTries(e.plans);
  return `# Brief : vidéo originale inspirée d'un modèle

## Ce que je veux créer

${e.note.trim() || '[À compléter : sujet, message, public, durée, format 16:9 ou 9:16, langue]'}

## Le modèle

- Titre : ${ligne(p.titre)}
- Auteur : ${ligne(p.auteurs).replace(/(^|; )=/g, '$1') || 'non précisé'}
- Lien : ${p.url}
${e.duree ? `- Durée totale : ${duree(e.duree)}\n` : ''}${plans.length > 1 ? `- Rythme : ${texteRythme(plans)}\n` : ''}
Les captures ont été choisies à la main : l'écart entre deux captures n'est pas forcément la durée d'un plan. Le son n'est pas fourni.

## Les plans capturés

${plans.map((x, i) => `${i + 1}. ${minutage(x.t)}${x.ecart !== null ? ` (${sec(x.ecart)} avant la capture suivante)` : ''}, fichier ${x.fichier}${ligne(x.note) ? `\n   Note : ${ligne(x.note)}` : ''}`).join('\n')}

planche.jpg réunit toutes les captures dans l'ordre.

## Ce que j'attends de toi

1. Analyse les images : composition, palette (codes hexadécimaux approximatifs), typographie, place du texte, lumière, enchaînement. Sépare ce que tu vois de ce que tu supposes.
2. Résume le style en 5 à 8 règles réutilisables.
3. Propose un découpage plan par plan pour ma vidéo : durée, image, texte à l'écran, mouvement, transition.
4. Après ma validation, crée la vidéo.

Inspire-toi du style et du rythme seulement. Ne reprends ni les images, ni les textes, ni les logos, ni les personnages, ni la musique du modèle.

## Source

${apa(p)}
`;
}
export const octetsImage = (dataUrl) => Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
/** Fichiers du dossier exporté ; planche : octets JPEG. */
export function fichiersModele(e, planche) {
  const t = new TextEncoder();
  const f = { 'brief.md': t.encode(brief(e)), 'planche.jpg': planche };
  for (const p of plansTries(e.plans)) { let n = p.fichier; for (let i = 2; f[n]; i++) n = p.fichier.replace('.jpg', `-${i}.jpg`); f[n] = octetsImage(p.img); }
  return f;
}

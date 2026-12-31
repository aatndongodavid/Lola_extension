// Fiche de provenance et citations.
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const jourLong = (j, m) => `${j === 1 ? '1er' : j} ${MOIS[m - 1]}`;

export function lireDate(s) {
  const m = /^\s*(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?(?!\d)/.exec(s || '');
  if (!m) return null;
  const mois = Number(m[2]) || 0;
  const ok = mois >= 1 && mois <= 12;
  return { annee: m[1], mois: ok ? mois : 0, jour: ok ? Number(m[3]) || 0 : 0 };
}
/** Date locale AAAA-MM-JJ. */
export const jourLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function nettoyerUrl(u) {
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()]) if (/^(utm_.*|fbclid|gclid|mc_eid)$/i.test(k)) x.searchParams.delete(k);
    return x.href;
  } catch { return u; }
}

/** « Nom, Prénom » ; « Prénom Nom » ; « =Organisation » pour un auteur collectif. */
function decouper(a) {
  if (a.startsWith('=')) return { org: a.slice(1).trim() };
  if (a.includes(',')) { const [n, ...p] = a.split(','); return { nom: n.trim(), prenom: p.join(' ').trim() }; }
  const mots = a.trim().split(/\s+/);
  return mots.length === 1 ? { org: mots[0] } : { nom: mots.pop(), prenom: mots.join(' ') };
}
const initiales = (p) => p.split(/\s+/).filter(Boolean).map((m) => m.split('-').filter(Boolean).map((x) => `${x[0].toUpperCase()}.`).join('-')).join(' ');
const listeAuteurs = (s) => String(s || '').split(';').map((x) => x.trim()).filter(Boolean);

/** Renvoie des segments { t, i } ; i = italique. */
export function apaSegments(p) {
  const noms = listeAuteurs(p.auteurs).map(decouper).map((a) => a.org || `${a.nom}, ${initiales(a.prenom)}`);
  let aut = noms.length > 20 ? `${noms.slice(0, 19).join(', ')}, … ${noms.at(-1)}`
    : noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0] || '';
  const site = p.site || '';
  if (!aut) aut = site;
  const d = lireDate(p.publie);
  const date = !d ? 's. d.' : p.revue || !d.mois ? d.annee : `${d.annee}, ${d.jour ? jourLong(d.jour, d.mois) : MOIS[d.mois - 1]}`;
  const titre = (p.titre || 'Sans titre').replace(/[.\s]+$/, '');
  const fin = /[?!]$/.test(titre) ? ' ' : '. ';
  const tete = aut ? `${aut.replace(/\.$/, '')}. (${date}). ` : '';
  const queue = aut ? '' : `(${date}). `;
  const lien = p.doi ? `https://doi.org/${p.doi}` : p.url;
  if (p.revue) {
    return [{ t: `${tete}${titre}${fin}${queue}` }, { t: p.volume ? `${p.revue}, ${p.volume}` : p.revue, i: true },
      { t: `${p.numero ? `(${p.numero})` : ''}${p.pages ? `, ${p.pages}` : ''}. ${lien}` }];
  }
  const genre = p.type === 'video' ? ' [Vidéo]' : '';
  const c = lireDate(p.consulte);
  const acces = !lien ? '' : /^https?:/.test(lien) ? (p.doi ? lien : `Consulté le ${jourLong(c.jour, c.mois)} ${c.annee}, à l’adresse ${lien}`) : `Fichier local : ${lien}`;
  return [{ t: tete }, { t: titre, i: true }, { t: `${genre}${genre ? '. ' : fin}${queue}${site && site !== aut ? `${site}. ` : ''}${acces}`.trimEnd() }];
}
export const apa = (p) => apaSegments(p).map((s) => s.t).join('');

const tex = (s) => String(s || '').replace(/\s+/g, ' ').replace(/[\\{}&%$#_~^]/g, (c) => ({ '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' }[c] || `\\${c}`));
const ascii = (s) => String(s || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();

export function cleBibtex(p) {
  const a = listeAuteurs(p.auteurs).map(decouper)[0];
  const mot = (p.titre || '').split(/[\s'’]+/).map(ascii).find((m) => m.length > 3) || '';
  return (ascii(a?.org || a?.nom || p.site).slice(0, 20) || 'source') + (lireDate(p.publie)?.annee || 'sd') + mot.slice(0, 20);
}
export function bibtex(p, cle = cleBibtex(p)) {
  const d = lireDate(p.publie);
  const auteurs = listeAuteurs(p.auteurs).map(decouper).map((a) => (a.org ? `{${tex(a.org)}}` : `${tex(a.nom)}, ${tex(a.prenom)}`)).join(' and ');
  const url = String(p.url || '').replace(/[{}\\\s]/g, encodeURIComponent);
  const champs = [
    ['author', auteurs || (p.site ? `{${tex(p.site)}}` : '')], ['title', `{${tex(p.titre || 'Sans titre')}}`],
    ['year', d?.annee], ['month', d?.mois || ''], ['journal', tex(p.revue)], ['volume', tex(p.volume)], ['number', tex(p.numero)],
    ['pages', tex(p.pages).replace(/[-–]+/, '--')], ['doi', p.doi], ['howpublished', p.revue ? '' : tex(p.site)],
    ['url', /^https?:/.test(url) ? url : ''], ['urldate', (p.consulte || '').slice(0, 10)],
    ['note', p.revue ? '' : `Consulté le ${(p.consulte || '').slice(0, 10)}`],
  ];
  return `@${p.revue ? 'article' : 'misc'}{${cle},\n${champs.filter(([, v]) => v).map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}\n`;
}

/** Fiche sous forme de lignes [libellé, valeur] pour l'affichage et Excel. */
export function ficheLignes(p) {
  return [
    ['Tableau', p.titreTableau], ['Titre de la source', p.titre], ['Auteurs', String(p.auteurs || '').replace(/(^|;\s*)=/g, '$1')], ['Site', p.site], ['Publié le', p.publie],
    ['URL', p.url], ['Consulté le', p.consulte], ['DOI', p.doi], ['Page du PDF', p.page], ['Sélecteur CSS', p.selecteur],
    ['Empreinte SHA-256', p.sha256], ['Citation APA', apa(p)], ['BibTeX', bibtex(p)], ['Code', p.code],
  ].filter(([, v]) => v);
}

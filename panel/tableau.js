// Espace de travail d'un tableau : aperçu, vérification, dessin, traduction, mémoire et preuve.
import * as db from '../src/lib/base.js';
import { brut, preparer, versCsv, versXlsx, versPandas, codeExtraction, empreinte, slug } from '../src/lib/exports.js';
import { apa, ficheLignes } from '../src/lib/provenance.js';
import { LANGUES, nomLangue, traduireTableau, traducteur, detecter } from '../src/lib/traduire.js';
import { versLatex, versDocx, versHtml } from '../src/lib/memoire.js';
import { bulletin } from '../src/lib/sante.js';
import { proposer, appliquer, codeNettoyage } from '../src/lib/nettoyer.js';
import { choisirForme, serieGraphique, colonnesNombres } from '../src/lib/graphique.js';
import { valeursCarte } from '../src/lib/carte.js';
import { codePreuve, celluleRef, referencer } from '../src/lib/preuve.js';
import { comparerTableaux, comparerTextes } from '../src/lib/changements.js';
import { extrairePdf } from '../src/lib/pdf.js';
import { nombreFr, sha256, temoinSur } from '../src/lib/texte.js';
import { app, h, bouton, avis, enregistrerFichier, copier, maintenant, pluriel, texteP, etiquette, liste, repli, chargerCartes, reglage, lirePage, lireTemoin } from './commun.js';
import { dessiner, svgExport, pngDepuisSvg } from './dessins.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const clone = (t) => ({ entetes: [...t.entetes], lignes: t.lignes.map((l) => [...l]) });

/** marques : cellules [ligne, colonne] à montrer ; clic : appelé avec (ligne, colonne, valeur). */
/** Flèches entre les valeurs, Entrée pour citer. */
function auClavier(ev) {
  const b = ev.currentTarget; const td = ev.target.closest('td.clic');
  if (ev.key === 'Enter' && td) { ev.preventDefault(); td.click(); return; }
  if (!/^Arrow/.test(ev.key)) return;
  const r = [...b.querySelectorAll('tbody tr')].map((x) => [...x.querySelectorAll('td.clic')]); const i = r.findIndex((l) => l.includes(td)); const c = td ? r[i].indexOf(td) : 0;
  const [y, x] = td ? [i + ({ ArrowDown: 1, ArrowUp: -1 }[ev.key] || 0), c + ({ ArrowRight: 1, ArrowLeft: -1 }[ev.key] || 0)] : [0, 0];
  if (r[y]?.[x]) { ev.preventDefault(); r[y][x].focus(); }
}
export function apercu(d, { max = 6, marques = [], clic = null } = {}) {
  const m = new Set(marques.map((x) => x.join())); const rangs = marques.length ? [...new Set(marques.map((x) => x[0]))].filter((i) => i < d.lignes.length).slice(0, 50) : d.lignes.slice(0, max).map((_, i) => i);
  return h('div', { className: 'apercu', tabIndex: 0, role: 'region', 'aria-label': clic ? 'Aperçu du tableau. Flèches pour choisir une valeur, Entrée pour la citer.' : 'Aperçu du tableau', ...(clic ? { onkeydown: auClavier } : {}) }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', { className: 'num', textContent: 'N°', title: 'Numéro de ligne' }), d.entetes.map((t, i) => h('th', { className: d.types[i] === 'nombre' ? 'n' : '', textContent: t, title: t })))),
    h('tbody', {}, rangs.map((i) => h('tr', {}, h('td', { className: 'num', textContent: i + 1 }), d.lignes[i].map((v, c) => h('td', { className: `${d.types[c] === 'nombre' ? 'n' : ''}${m.has(`${i},${c}`) ? ' marque' : ''}${clic ? ' clic' : ''}`, textContent: v ?? '', title: v ?? '', ...(clic ? { tabIndex: -1, onclick: () => clic(i, c, v) } : {}) })))))));
}

export function exporteurs(e) {
  const p = e.provenance; const d = () => preparer(e.donnees, e.options); const nom = () => slug(p.titreTableau || p.titre);
  const fiche = () => [...ficheLignes(p), ['Code de preuve', codePreuve(e.id)], ...(e.journal || []).map((x) => ['Transformation', x])];
  return [
    bouton('CSV', () => enregistrerFichier(versCsv(d()), `${nom()}.csv`, 'text/csv')),
    bouton('Excel', () => enregistrerFichier(versXlsx(d(), fiche()), `${nom()}.xlsx`, XLSX)),
    bouton('Pandas', () => enregistrerFichier(versPandas(d(), p), `${nom()}.py`, 'text/x-python')),
  ];
}

/** e : élément gardé ou en attente. garde() dit s'il est dans la bibliothèque. */
export function espaceTableau(e, { sauver = async () => {}, garde = () => false, marques = [] } = {}) {
  const zone = h('div'); const outils = h('div'); let vus = 6; let montre = marques;
  const change = async (journal) => {
    if (journal) (e.journal ??= []).push(journal);
    montre = []; dessinerTout(); await sauver();
  };
  const transformer = async (t, journal) => { e.origine ??= clone(e.donnees); e.donnees = t; await change(journal); };
  const citer = async (l, c, v) => { if (!garde()) { avis('Garde d’abord ce tableau dans le projet : la référence pointera vers lui.'); return; } await copier(referencer(typeof v === 'number' ? nombreFr(v) : v ?? '', codePreuve(e.id), l, c)); avis(`Copié avec sa preuve : ${codePreuve(e.id)}:${celluleRef(l, c)}`); };
  function dessinerApercu() {
    const d = preparer(e.donnees, e.options); const n = d.lignes.length; const nb = montre.length ? new Set(montre.map((x) => x[0])).size : Math.min(vus, n);
    const plus = montre.length ? bouton('Revenir au début', () => { montre = []; dessinerApercu(); }, 'lien') : vus < n && vus < 500 ? bouton('Afficher plus', () => { vus = Math.min(500, vus * 5); dessinerApercu(); }, 'lien') : null;
    zone.replaceChildren(apercu(d, { max: vus, marques: montre, clic: citer }),
      h('p', { className: 'meta sous' }, `${nb.toLocaleString('fr')} ${nb > 1 ? 'lignes affichées' : 'ligne affichée'} sur ${n.toLocaleString('fr')}. Clique sur une valeur pour la citer. `, plus),
      ...(d.ambigues.length ? [texteP(`Format de nombre incertain (${d.ambigues.map((i) => d.entetes[i]).slice(0, 3).join(', ')}) : gardé en texte. Précise-le ci-dessous.`, 'alerte')] : []),
      ...(e.origine ? [h('p', { className: 'meta' }, `Modifié : ${e.journal.join(' ; ')}. `, bouton('Revenir à l’original', async () => { e.donnees = e.origine; delete e.origine; delete e.journal; await change(); }, 'lien'))] : []));
  }
  const reglages = h('div', { className: 'reglages' },
    h('label', {}, h('input', { type: 'checkbox', checked: e.options.entete, onchange: (ev) => { e.options.entete = ev.target.checked; change(); } }), ' 1re ligne = titres'),
    h('label', {}, 'Nombres ', liste([['auto', 'automatique'], ['virgule', '1 234,5'], ['point', '1,234.5'], ['texte', 'laisser en texte']], e.options.nombres, { onchange: (ev) => { e.options.nombres = ev.target.value; change(); } })));
  function dessinerTout() {
    dessinerApercu();
    const ouverts = new Set([...outils.querySelectorAll(':scope > details[open] > summary')].map((x) => x.textContent));
    outils.replaceChildren(repli('Vérifier et nettoyer', verifier), repli('Voir en graphique ou en carte', voir), repli('Traduire', traduction), repli('Mettre dans mon mémoire', memoire));
    outils.querySelectorAll(':scope > details').forEach((d) => { if (ouverts.has(d.firstChild.textContent)) d.open = true; });
  }

  async function verifier() {
    const t = brut(e.donnees, e.options); const b = bulletin(t, e.options.nombres); const { lieux } = await chargerCartes(); const props = proposer(t, lieux);
    const mots = { grave: 'À corriger', attention: 'À vérifier', info: 'À savoir' };
    const constats = b.constats.length ? h('ul', { className: 'constats' }, b.constats.map((c) => h('li', { className: c.niveau }, h('strong', { textContent: `${mots[c.niveau]} · ${c.titre}` }), h('p', { textContent: c.detail }), c.cellules.length ? bouton('Montrer dans le tableau', () => { montre = c.cellules; dessinerApercu(); zone.scrollIntoView({ block: 'nearest' }); }, 'lien') : null))) : texteP('Rien d’anormal repéré : pas de doublon, de total faux ni de valeur inhabituelle.');
    const nb = b.colonnes.filter((c) => c.type === 'nombre' && c.min !== undefined);
    const resume = nb.length ? h('details', {}, h('summary', { textContent: 'Résumé des colonnes de nombres' }), apercu({ entetes: ['Colonne', 'Min', 'Médiane', 'Moyenne', 'Max', 'Manquants'], types: ['texte', ...Array(5).fill('nombre')], lignes: nb.map((c) => [c.nom, ...[c.min, c.mediane, c.moyenne, c.max].map((x) => nombreFr(+x.toPrecision(6))), c.manquants]) }, { max: 50 })) : null;
    const choix = new Set(props); const noms = { unite: 'Sortir l’unité', date: 'Harmoniser les dates', nom: 'Harmoniser les noms' };
    const net = props.length ? [h('h4', { textContent: 'Nettoyage proposé' }), props.map((p) => h('label', { className: 'case' }, h('input', { type: 'checkbox', checked: true, onchange: (ev) => { if (ev.target.checked) choix.add(p); else choix.delete(p); } }), h('span', {}, `${noms[p.genre]}, ${p.colonne} (${pluriel(Object.keys(p.change).length, 'valeur')}) : ${p.exemple}`, p.incertain ? h('em', { textContent: ' Jour et mois impossibles à distinguer : lu comme jour/mois.' }) : null))),
      h('div', { className: 'actions' }, bouton('Appliquer', async () => { const l = [...choix]; if (!l.length) throw new Error('Coche au moins un nettoyage.'); await transformer(appliquer(t, l), `nettoyage (${l.map((p) => p.colonne).join(', ')})`); e.options.entete = true; }, 'fort'), bouton('Copier le code Python', () => copier(codeNettoyage([...choix]))))] : [];
    return [constats, resume, ...net];
  }

  async function voir(corps) {
    const d = preparer(e.donnees, e.options); const nums = colonnesNombres(d); const forme = choisirForme(d);
    if (!forme) return texteP('Il faut au moins une colonne de nombres. Vérifie le réglage « Nombres » ci-dessus.');
    const { cartes, lieux } = await chargerCartes(); const p = e.provenance; const zoneDessin = h('div'); const etat = { ...forme, carte: !!valeursCarte(d, lieux) };
    let courant; const titre = () => `${d.entetes[etat.y]}${p.titreTableau ? `, ${p.titreTableau}` : ''}`;
    const tracer = () => {
      const c = etat.forme === 'carte' ? valeursCarte(d, lieux, etat.y) : null;
      if (c) courant = ['carte', { zones: cartes[c.carte].zones, valeurs: c.valeurs, nomY: d.entetes[c.colVal] }]; else courant = [etat.forme, serieGraphique(d, etat)];
      const note = c ? (c.inconnus.length ? `Absents de la carte : ${c.inconnus.slice(0, 5).join(', ')}.` : '') : courant[1].total > courant[1].points.length ? `Les ${courant[1].points.length} plus grandes valeurs sur ${courant[1].total}.` : '';
      if (!c && !courant[1].points.length) { zoneDessin.replaceChildren(texteP('Aucune valeur à dessiner pour ce choix.')); return; }
      zoneDessin.replaceChildren(h('h4', { textContent: titre() }), dessiner(...courant, Math.max(280, Math.min(760, corps.clientWidth || 340))), texteP(note));
    };
    if (etat.carte) etat.forme = 'carte';
    const export_ = () => { if (!courant) throw new Error('Rien à exporter.'); return svgExport(...courant, titre(), apa(p)); };
    const r = [h('div', { className: 'reglages' }, h('label', {}, 'Forme ', liste([['barres', 'barres'], ['courbe', 'courbe'], ...(etat.carte ? [['carte', 'carte']] : [])], etat.forme, { onchange: (ev) => { etat.forme = ev.target.value; tracer(); } })),
      h('label', {}, 'Valeurs ', liste(nums.map((c) => [String(c), d.entetes[c]]), String(etat.y), { onchange: (ev) => { etat.y = Number(ev.target.value); tracer(); } })),
      h('label', {}, 'Par ', liste(d.entetes.map((x, c) => [String(c), x]), String(etat.x), { onchange: (ev) => { etat.x = Number(ev.target.value); tracer(); } }))), zoneDessin,
    h('div', { className: 'actions' }, bouton('Image PNG', async () => enregistrerFichier(await pngDepuisSvg(export_()), `${slug(titre())}.png`, 'image/png')), bouton('Image SVG', () => enregistrerFichier(export_(), `${slug(titre())}.svg`, 'image/svg+xml')))];
    corps.replaceChildren(...r); tracer(); return null;
  }

  async function traduction() {
    const etat = texteP(''); const devine = await detecter([e.donnees.entetes, ...e.donnees.lignes.slice(0, 20)].flat().join(' ')); const vers = await reglage('langue', 'fr');
    const a = liste(LANGUES, devine || 'en'); const b = liste(LANGUES, vers, { onchange: (ev) => chrome.storage.local.set({ langue: ev.target.value }) });
    return [h('div', { className: 'reglages' }, h('label', {}, 'De ', a), h('label', {}, 'vers ', b)), h('div', { className: 'actions' }, bouton('Traduire le tableau', async () => {
      etat.textContent = 'Préparation du traducteur…';
      try {
        const t = await traducteur(a.value, b.value, (x) => { etat.textContent = `Téléchargement de la langue : ${Math.round(x * 100)} %`; });
        const r = await traduireTableau(e.donnees, t.traduire, (i, n) => { etat.textContent = `Traduction ${i + 1} sur ${n}…`; }); t.fermer();
        await transformer(r, `traduction automatique, ${nomLangue(a.value)} vers ${nomLangue(b.value)}`);
      } catch (x) { etat.textContent = ''; throw x; }
    }, 'fort')), etat, texteP('La traduction se fait sur ton ordinateur. Relis surtout les noms propres.')];
  }

  function memoire() {
    const p = e.provenance; const champ = h('input', { value: p.legende || p.titreTableau || p.titre || '', onchange: (ev) => { p.legende = ev.target.value.trim(); sauver(); } }); const d = () => preparer(e.donnees, e.options); const pr = () => ({ ...p, legende: champ.value.trim() || p.titre }); const nom = () => slug(champ.value);
    return [etiquette('Légende', champ), h('div', { className: 'actions' }, bouton('Word (.docx)', () => enregistrerFichier(versDocx(d(), pr()), `${nom()}.docx`, DOCX), 'fort'), bouton('Copier pour Word', () => copier(versCsv(d(), '\t'), versHtml(d(), pr()))), bouton('LaTeX (.tex)', () => enregistrerFichier(versLatex(d(), pr()), `${nom()}.tex`, 'text/x-tex')), bouton('Copier le LaTeX', () => copier(versLatex(d(), pr())))),
      texteP('Le tableau arrive légendé et sourcé. Dans Word, le numéro se met à jour avec les autres tableaux : tout sélectionner puis F9.')];
  }
  dessinerTout();
  return [zone, reglages, outils];
}

// ---------- Témoin ----------
/** Garde la page telle qu'elle est au moment de l'extraction. */
export async function garderTemoin(id, tab, visible = true) {
  const w = await lireTemoin(tab.id); if (!w) return null;
  let image = '';
  if (visible && tab.active) { try { const b = await createImageBitmap(await (await fetch(await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 80 }))).blob()); const k = Math.min(1, 1280 / b.width); const c = h('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); image = c.toDataURL('image/jpeg', 0.7); } catch { /* capture refusée : la copie du contenu suffit */ } }
  const t = { id, html: w.html, texte: w.texte, image, date: new Date().toISOString(), sha256: await sha256(w.html) };
  await db.mettreTemoin(t); return t;
}
export async function blocTemoin(id) {
  const w = await db.temoin(id); if (!w) return [texteP('Aucune copie témoin pour cet élément.')];
  const cadre = () => { const f = h('iframe', { className: 'temoin', title: 'Copie témoin de la page' }); f.setAttribute('sandbox', ''); f.srcdoc = temoinSur(w.html); return f; };
  const intact = w.html && w.sha256 ? (await sha256(w.html)) === w.sha256 : null;
  return [texteP(`Copie du ${new Date(w.date).toLocaleString('fr')}, sans script ni image distante.${intact === false ? ' Attention : elle a été modifiée depuis.' : intact ? ' Contenu intact (empreinte vérifiée).' : ''}`, intact === false ? 'alerte' : 'meta'), w.image ? h('img', { className: 'capture', src: w.image, alt: 'Capture de la page au moment de l’extraction' }) : null,
    h('details', { ontoggle: (ev) => { if (ev.target.open && !ev.target.querySelector('iframe')) ev.target.append(cadre()); } }, h('summary', { textContent: 'Lire la page gardée' })), h('div', { className: 'actions' }, bouton('Télécharger la copie', () => enregistrerFichier(temoinSur(w.html), `temoin-${codePreuve(id)}.html`, 'text/html')))];
}

// ---------- Preuve et changements d'un élément gardé ----------
export function blocPreuve(e) {
  const code = codePreuve(e.id); const zone = h('div');
  return [h('p', { className: 'code' }, h('strong', { textContent: code }), bouton('Copier le code', () => copier(`[${code}]`), 'lien')), texteP(e.donnees ? 'Clique sur une valeur du tableau : elle se copie avec sa référence, prête à coller dans ton mémoire.' : 'Colle ce code dans ton texte : Outils, « Retrouver une preuve » te ramène ici.'),
    ['tableau', 'page'].includes(e.genre) && /^https?:/.test(e.provenance.url) ? h('div', { className: 'actions' }, bouton('La source a-t-elle changé ?', async () => { zone.replaceChildren(texteP('Relecture de la source…')); try { zone.replaceChildren(...await relireSource(e)); } catch (x) { zone.replaceChildren(texteP(x.message, 'alerte')); } })) : null, zone, repli('Copie témoin', () => blocTemoin(e.id))];
}
async function relireSource(e) {
  const p = e.provenance; let neuf; const avant = e.origine || e.donnees;
  if (e.genre === 'page') {
    const r = await lirePage(p.url, { temoin: true }); const c = comparerTextes(e.texte, r.temoin?.texte || ''); if (!c.ajouts.length && !c.retraits.length) return [texteP('La page n’a pas changé.')];
    return [texteP(`${pluriel(c.ajouts.length, 'ligne ajoutée', 'lignes ajoutées')}, ${pluriel(c.retraits.length, 'ligne retirée', 'lignes retirées')}.`), h('ul', { className: 'diff' }, c.retraits.slice(0, 20).map((x) => h('li', { className: 'moins', textContent: `− ${x}` })), c.ajouts.slice(0, 20).map((x) => h('li', { className: 'plus', textContent: `+ ${x}` })))];
  }
  if (p.type === 'pdf') { const r = await fetch(p.url, { credentials: 'include' }); if (!r.ok) throw new Error(`Le site répond ${r.status}.`); const x = await extrairePdf(new Uint8Array(await r.arrayBuffer()), { racine: chrome.runtime.getURL('') }); neuf = x.tableaux.filter((t) => t.page === Number(p.page)); } else neuf = (await lirePage(p.urlExtraction || p.url)).tableaux;
  const memes = (t) => t.entetes.filter((x) => avant.entetes.includes(x)).length / Math.max(1, avant.entetes.length); const t = neuf.find((x) => x.selecteur && x.selecteur === p.selecteur && memes(x) >= 0.5) || [...neuf].sort((a, b) => memes(b) - memes(a))[0];
  if (!t || memes(t) < 0.3) throw new Error('Le tableau n’est plus sur la page, ou sa structure a changé. La copie témoin garde la version d’origine.');
  const c = comparerTableaux(avant, t); if (c.identique) return [texteP(`Aucun changement depuis le ${p.consulte}.`)];
  const lignes = [[c.ajoutees, 'Lignes ajoutées'], [c.retirees, 'Lignes retirées'], [c.colonnesAjoutees, 'Colonnes ajoutées'], [c.colonnesRetirees, 'Colonnes retirées']].filter(([l]) => l.length).map(([l, n]) => texteP(`${n} : ${l.slice(0, 8).join(', ')}${l.length > 8 ? '…' : ''}`));
  return [texteP(`Changements depuis le ${p.consulte} :`), c.modifiees.length ? apercu({ entetes: ['Ligne', 'Colonne', 'Avant', 'Maintenant'], types: Array(4).fill('texte'), lignes: c.modifiees.map((m) => [m.ligne, m.colonne, m.avant, m.apres]) }, { max: 100 }) : null, ...lignes,
    h('div', { className: 'actions' }, bouton('Garder la nouvelle version à part', async () => { const d = { entetes: t.entetes, lignes: t.lignes }; await db.mettreElement({ ...nouvelElement(d, { ...p, consulte: maintenant(), sha256: await empreinte(d) }), options: { ...e.options } }); avis('Nouvelle version gardée ; l’ancienne reste intacte.'); await app.rafraichir(); }))].filter(Boolean);
}

// ---------- Carte d'un tableau trouvé ----------
export const nouvelElement = (donnees, provenance) => ({ id: crypto.randomUUID(), projet: app.courant(), genre: 'tableau', cree: new Date().toISOString(), note: '', donnees, options: { entete: true, nombres: 'auto' }, relectures: [], provenance });
/** t : { entetes, lignes, titreTableau, selecteur, page } ; base : provenance ; tab : onglet à photographier. */
export function carteTableau(t, base, { tab = null, titre = '' } = {}) {
  const donnees = { entetes: t.entetes, lignes: t.lignes };
  const prov = { ...base, titreTableau: t.titreTableau || base.titreTableau || '', consulte: maintenant(), selecteur: t.selecteur || '', page: t.page || 0 };
  prov.code = codeExtraction(prov);
  const e = nouvelElement(donnees, prov); let garde = false; const zoneCode = h('span', { className: 'meta' });
  const pret = empreinte(donnees).then((x) => { prov.sha256 = x; });
  const garder = bouton('Garder dans le projet', async () => {
    await pret; if (!garde) e.projet = app.courant();
    const projet = e.projet; await db.mettreElement(e); garde = true;
    if (tab && await reglage('temoin', true)) await garderTemoin(e.id, await chrome.tabs.get(tab.id)).catch((x) => console.info('Témoin impossible', x.message));
    garder.textContent = 'Gardé'; zoneCode.textContent = ` ${codePreuve(e.id)}`; avis(projet === app.courant() ? `Gardé dans « ${app.nomProjet()} » avec sa preuve` : 'Mis à jour'); await app.rafraichir();
  }, 'fort');
  return h('article', { className: 'carte' }, h('h3', { textContent: titre || prov.titreTableau || (t.page ? `Tableau page ${t.page}` : 'Tableau sans titre') }),
    texteP(`${pluriel(t.lignes.length, 'ligne')}, ${pluriel(t.entetes.length, 'colonne')}${t.page ? `, page ${t.page}` : ''}`), t.tronque ? texteP('Tableau très long : seules les 50 000 premières lignes sont prises.', 'alerte') : null,
    espaceTableau(e, { garde: () => garde, sauver: async () => { if (garde) { await db.mettreElement(e); await app.rafraichir(); } } }), h('div', { className: 'actions' }, garder, exporteurs(e), zoneCode));
}

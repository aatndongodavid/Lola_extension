// Onglet Outils : prouver, analyser, étudier, collecter, partager.
import * as db from '../src/lib/base.js';
import { zipSync, unzipSync, strToU8, strFromU8 } from '../vendor/fflate.js';
import { preparer, versCsv, slug } from '../src/lib/exports.js';
import { apa, bibtex, nettoyerUrl } from '../src/lib/provenance.js';
import { codePreuve, celluleRef, lireCode, parCode, verifierTexte } from '../src/lib/preuve.js';
import { chercherSources, extraitAutour, chiffres } from '../src/lib/sources.js';
import { reconcilier } from '../src/lib/reconcilier.js';
import { texteBrut } from '../src/lib/changements.js';
import { empiler, colonnesCommunes, croiser } from '../src/lib/fusion.js';
import { extrairePdf, extrairePdfScanne, tableauxDepuisItems } from '../src/lib/pdf.js';
import { lecteurOcr, preparerImage, itemsDepuisMots } from '../src/lib/ocr.js';
import { calibrer, arrondir } from '../src/lib/courbe.js';
import { trous, noterCarte, versAnki, versCsvQuiz } from '../src/lib/revision.js';
import { versRis } from '../src/lib/biblio.js';
import { contexteClaude } from '../src/lib/contexte.js';
import { adresses, robotsAutorise, attenteRobots, MAX_PAGES } from '../src/lib/collecte.js';
import { proposerLecture } from '../src/lib/lecture.js';
import { lireTableau } from '../src/lib/importer.js';
import { apparier, permis } from '../src/lib/formulaire.js';
import { LANGUES, traducteur, detecter, nomLangue } from '../src/lib/traduire.js';
import { nombreFr, plat, uneLigne } from '../src/lib/texte.js';
import { jourLocal } from '../src/lib/provenance.js';
import { app, h, bouton, avis, dialogue, enregistrerFichier, copier, maintenant, pluriel, texteP, etiquette, liste, lien, repli, chargerCartes, reglage, lirePage, selection } from './commun.js';
import { carteTableau, garderTemoin, nouvelElement } from './tableau.js';

const zoneTexte = (props) => h('textarea', { rows: 3, ...props });
const actions = (...b) => h('div', { className: 'actions' }, b);
const duProjet = async (genre) => (await db.elements()).filter((e) => e.projet === app.courant() && (!genre || e.genre === genre));
const nomTableau = (e) => `${e.provenance.titreTableau || e.provenance.titre || 'Sans titre'} (${codePreuve(e.id).slice(5)})`;
async function tableauxGardes(min = 1) { const t = await duProjet('tableau'); if (t.length < min) throw new Error(min > 1 ? `Garde d’abord au moins ${min} tableaux dans ce projet.` : 'Garde d’abord un tableau dans ce projet.'); return t; }
const provPage = async () => { const t = await app.onglet(); return { type: 'web', titre: t?.title || '', ...app.metaPage(), url: nettoyerUrl(t?.url || ''), consulte: maintenant() }; };
const provCalcul = (titre, code, extra = {}) => ({ type: 'calcul', titre, site: 'Compilation personnelle', url: '', consulte: maintenant(), code, ...extra });
const champFichier = (accept, f, props = {}) => h('input', { type: 'file', accept, onchange: async (ev) => { const x = [...ev.target.files]; ev.target.value = ''; if (x.length) { try { await f(x); } catch (e) { console.warn(e); avis(e.message); } } }, ...props });
const py = (s) => JSON.stringify(String(s ?? ''));
const voir = (e, ref = null) => bouton('Ouvrir la preuve', () => app.ouvrirElement(e.id, ref));

// ---------- Prouver ----------
function retrouver() {
  const champ = h('input', { placeholder: 'LOLA-XXXXXXXX:B4' }); const zone = h('div');
  const chercher = async () => {
    const r = lireCode(champ.value); if (!r) throw new Error('Ce code n’a pas la bonne forme. Exemple : LOLA-7F3K2A9C:B4');
    const e = parCode(await db.elements(), r.code); if (!e) { zone.replaceChildren(texteP('Aucune donnée ne porte ce code dans ta bibliothèque. Si elle vient de quelqu’un d’autre, ouvre d’abord son fichier .lola.', 'alerte')); return; }
    await app.ouvrirElement(e.id, r);
  };
  champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') chercher().catch((x) => avis(x.message)); });
  return [texteP('Un chiffre de ton mémoire porte un code ? Colle-le ici pour revoir la page, la date et la capture d’origine.'), etiquette('Code', champ), actions(bouton('Retrouver', chercher, 'fort')), zone];
}
const ETATS = { exact: ['Conforme', 'ok'], different: ['Écart', 'grave'], source: ['Source trouvée', 'ok'], absente: ['Cellule absente', 'grave'], inconnu: ['Code inconnu', 'attention'] };
function verifierMemoire() {
  const t = zoneTexte({ rows: 5, placeholder: 'Colle un passage de ton mémoire', 'aria-label': 'Texte du mémoire' }); const zone = h('div');
  const lancer = async (texte) => {
    const r = verifierTexte(texte, await db.elements()); if (!r.length) { zone.replaceChildren(texteP('Aucun code Lola dans ce texte.')); return; }
    const bons = r.filter((x) => ['exact', 'source'].includes(x.etat)).length;
    zone.replaceChildren(texteP(`${bons} sur ${r.length} : ${bons === r.length ? 'tout est conforme.' : 'regarde les écarts ci-dessous.'}`), h('ul', { className: 'constats' }, r.map((x) => h('li', { className: ETATS[x.etat][1] }, h('strong', { textContent: `${ETATS[x.etat][0]} · ${x.ref}` }), h('p', { textContent: `… ${x.contexte}${x.etat === 'different' ? `. La donnée gardée vaut ${typeof x.attendu === 'number' ? nombreFr(x.attendu) : x.attendu}.` : ''}` }), x.element ? voir(x.element, x) : null))));
  };
  return [texteP('Lola relit tous les codes d’un texte et compare chaque chiffre à la donnée gardée.'), t, actions(bouton('Vérifier le texte', () => lancer(t.value), 'fort')), etiquette('Ou un document Word', champFichier('.docx', async ([f]) => {
    if (f.size > 100e6) throw new Error('Document trop lourd.');
    const z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => x.name === 'word/document.xml' && x.originalSize < 100e6 }); if (!z['word/document.xml']) throw new Error('Ce fichier n’est pas un document Word lisible.');
    await lancer(texteBrut(strFromU8(z['word/document.xml']).replace(/<\/w:p>/g, '\n').replace(/<w:(tab|br)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')));
  })), zone];
}
function detecteur() {
  const t = zoneTexte({ placeholder: 'Ex. : 60 % des jeunes sont au chômage', 'aria-label': 'Affirmation à vérifier' }); const liens = h('input', { type: 'checkbox', checked: true }); const zone = h('div');
  const mot = { exact: ['Même valeur', 'ok'], proche: ['Écart', 'attention'] };
  const ligne = (r, titre, action) => h('li', { className: mot[r.accord][1] }, h('strong', { textContent: `${mot[r.accord][0]} · ${titre}` }), h('p', { textContent: `${r.extrait}. Cité : ${nombreFr(r.cite)}, trouvé : ${nombreFr(r.valeur)}.` }), action);
  return [texteP('Sélectionne une phrase avec un chiffre. Lola cherche s’il est dans ta bibliothèque ou dans les liens de la page.'), t, h('label', { className: 'case' }, liens, ' Ouvrir aussi les liens proches de la phrase (8 au plus)'),
    actions(bouton('Prendre la sélection', async () => { t.value = await selection(); if (!t.value) throw new Error('Sélectionne d’abord une phrase dans la page.'); }), bouton('Chercher la source', async () => {
      const phrase = t.value.trim(); if (!chiffres(phrase).length) throw new Error('Cette phrase ne contient aucun chiffre à vérifier.');
      const ul = h('ul', { className: 'constats' }); const etat = texteP('Recherche dans la bibliothèque…'); zone.replaceChildren(etat, ul); let n = 0; let lus = 0; let refus = 0;
      for (const r of chercherSources(phrase, await db.elements()).slice(0, 8)) { n++; ul.append(ligne(r, nomTableau(r.element), voir(r.element, r))); }
      if (liens.checked) {
        const tab = await app.onglet(); const urls = tab?.id ? (await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [phrase.slice(0, 80)], func: liensProches }).catch(() => []))[0]?.result || [] : [];
        for (const u of urls) {
          etat.textContent = `Lecture des liens : ${++lus} sur ${urls.length}`;
          try {
            const r = await fetch(u.url, { credentials: 'omit', signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status); if (Number(r.headers.get('content-length')) > 20e6) throw new Error('trop lourd');
            const texte = /pdf/.test(r.headers.get('content-type') || '') ? (await extrairePdf(new Uint8Array(await r.arrayBuffer()), { racine: chrome.runtime.getURL(''), maxPages: 40 })).texte : texteBrut(await r.text());
            const x = extraitAutour(texte, phrase); if (x) { n++; ul.append(ligne(x, u.texte || u.url, lien(u.url, 'Ouvrir la page'))); }
          } catch { refus++; }
        }
      }
      etat.textContent = n ? `${pluriel(n, 'piste')} à lire.` : 'Aucune source retrouvée. Cela ne veut pas dire que le chiffre est faux.'; if (refus) etat.textContent += ` ${pluriel(refus, 'lien')} illisible${refus > 1 ? 's' : ''}.`;
    }, 'fort')), zone, texteP('La recherche compare des mots et des nombres : lis toujours le passage avant de conclure.')];
}
/** Dans la page : liens du paragraphe visé d'abord, puis du reste de l'article. */
function liensProches(debut) {
  const n = (s) => s.replace(/\s+/g, ' ').trim(); const cible = [...document.querySelectorAll('p,li,td,blockquote,figcaption,div')].filter((e) => n(e.textContent).includes(n(debut))).at(-1);
  const zones = [cible, cible?.parentElement, document.querySelector('article,main,#content') || document.body].filter(Boolean); const vus = new Map();
  for (const z of zones) for (const a of z.querySelectorAll('a[href]')) { const u = a.href.split('#')[0]; if (/^https?:/.test(u) && u !== location.href.split('#')[0] && !/facebook|twitter|x\.com|linkedin|whatsapp|mailto|login|signin|compte|\/(tag|category|author)\//i.test(u) && !vus.has(u)) vus.set(u, n(a.textContent).slice(0, 80)); }
  return [...vus].slice(0, 8).map(([url, texte]) => ({ url, texte }));
}
function reconciliateur() {
  const lieu = h('input', { placeholder: 'Douala' }); const mesure = h('input', { placeholder: 'population' }); const zone = h('div');
  return [texteP('Deux sources ne disent pas la même chose ? Lola les met côte à côte et cherche ce qui l’explique.'), etiquette('Lieu ou nom', lieu), etiquette('Mesure', mesure), actions(bouton('Comparer', async () => {
    if (!lieu.value.trim()) throw new Error('Indique un lieu ou un nom.'); const { lieux } = await chargerCartes(); const r = reconcilier(lieu.value, await db.elements(), mesure.value, lieux);
    if (r.valeurs.length < 2) { zone.replaceChildren(texteP(r.valeurs.length ? 'Une seule source gardée en parle. Garde un deuxième tableau pour comparer.' : 'Aucun tableau gardé ne contient ce nom avec cette mesure.')); return; }
    zone.replaceChildren(texteP(r.ecart ? `Écart de ${nombreFr(+(r.ecart * 100).toFixed(1))} % entre la plus petite et la plus grande valeur.` : 'Toutes les sources donnent la même valeur.', r.ecart > 0.05 ? 'alerte' : 'meta'),
      h('ul', { className: 'constats' }, r.valeurs.slice(0, 20).map((v) => h('li', {}, h('strong', { textContent: `${nombreFr(v.valeur)}${v.annee ? ` · ${v.annee}` : ''}` }), h('p', { textContent: [v.colonne, v.source, v.perimetre.join(' et ')].filter(Boolean).join(' · ') }), voir(v.element, v)))), r.pistes.length ? h('h4', { textContent: 'Pistes d’explication' }) : '', h('ul', {}, r.pistes.map((p) => h('li', { textContent: p }))));
  }, 'fort')), zone];
}

// ---------- Analyser ----------
async function fusion() {
  const ts = await tableauxGardes(2); const zone = h('div'); const opts = ts.map((e) => [e.id, nomTableau(e)]); const a = liste(opts, ts[1].id); const b = liste(opts, ts[0].id); const reglages = h('div'); const { lieux } = await chargerCartes();
  const de = (s) => { const e = ts.find((x) => x.id === s.value); const d = preparer(e.donnees, { ...e.options, nombres: 'texte' }); return { e, t: { entetes: d.entetes, lignes: d.lignes } }; };
  const montrer = (t, titre, e, code, note) => zone.replaceChildren(note ? texteP(note) : '', carteTableau({ ...t, titreTableau: titre }, provCalcul(titre, code, { note: '' }), { titre }));
  const preparerCroix = () => {
    const [x, y] = [de(a), de(b)]; const c = colonnesCommunes(x.t, y.t, lieux); const [m] = c; const ia = liste(x.t.entetes.map((n, i) => [String(i), n]), String(m?.a ?? 0)); const ib = liste(y.t.entetes.map((n, i) => [String(i), n]), String(m?.b ?? 0)); const g = liste([['gauche', 'toutes les lignes du premier'], ['commun', 'seulement les lignes communes'], ['tout', 'toutes les lignes des deux']]);
    reglages.replaceChildren(texteP(m ? `Colonne commune repérée : ${x.t.entetes[m.a]} et ${y.t.entetes[m.b]} (${pluriel(m.communs, 'valeur commune', 'valeurs communes')}).` : 'Aucune colonne commune évidente : choisis-la.', m ? 'meta' : 'alerte'), etiquette('Colonne du premier', ia), etiquette('Colonne du second', ib), etiquette('Garder', g), actions(bouton('Croiser', () => {
      const [p, q] = [de(a), de(b)]; if (p.e.id === q.e.id) throw new Error('Choisis deux tableaux différents.'); const r = croiser(p.t, q.t, Number(ia.value), Number(ib.value), g.value, lieux); if (!r.t.lignes.length) throw new Error('Aucune ligne commune avec ces colonnes.');
      const how = { gauche: 'left', commun: 'inner', tout: 'outer' }[g.value]; const notes = [r.sansPaireA.length ? `Sans correspondance dans le second : ${r.sansPaireA.slice(0, 5).join(', ')}.` : '', r.sansPaireB.length ? `Sans correspondance dans le premier : ${r.sansPaireB.slice(0, 5).join(', ')}.` : '', r.repetees.length ? `Attention, ces valeurs se répètent et multiplient les lignes : ${r.repetees.slice(0, 5).join(', ')}.` : ''].filter(Boolean).join(' ');
      montrer(r.t, `${p.e.provenance.titreTableau || p.e.provenance.titre} × ${q.e.provenance.titreTableau || q.e.provenance.titre}`, null, `# Croisement de ${codePreuve(p.e.id)} et ${codePreuve(q.e.id)}\n# Sources : ${uneLigne(p.e.provenance.url)} ; ${uneLigne(q.e.provenance.url)}\n# Lola rapproche aussi les noms de lieux écrits en français et en anglais.\ndf = a.merge(b, left_on=${py(p.t.entetes[ia.value])}, right_on=${py(q.t.entetes[ib.value])}, how="${how}")\n`, notes);
    }, 'fort'), bouton('Empiler', () => {
      const [p, q] = [de(a), de(b)]; if (p.e.id === q.e.id) throw new Error('Choisis deux tableaux différents.');
      montrer(empiler([p, q].map((z) => ({ t: z.t, source: codePreuve(z.e.id) }))), `${p.e.provenance.titreTableau || p.e.provenance.titre} + ${q.e.provenance.titreTableau || q.e.provenance.titre}`, null, `# Empilement de ${codePreuve(p.e.id)} et ${codePreuve(q.e.id)}\n# Sources : ${uneLigne(p.e.provenance.url)} ; ${uneLigne(q.e.provenance.url)}\ndf = pd.concat([a, b], ignore_index=True)\n`, 'La colonne Source dit d’où vient chaque ligne.');
    })));
  };
  a.addEventListener('change', preparerCroix); b.addEventListener('change', preparerCroix); preparerCroix();
  return [texteP('Croiser ajoute les colonnes du second tableau au premier. Empiler met les lignes l’une sous l’autre, pour plusieurs années par exemple.'), etiquette('Premier tableau', a), etiquette('Second tableau', b), reglages, zone];
}
const choixLangueOcr = () => liste([['fra', 'français'], ['eng', 'anglais'], ['fra+eng', 'français et anglais']]);
/** Lit un PDF scanné ou une image, et montre les tableaux trouvés. */
export async function lireParOcr(fichierOuOctets, { nom, url, pdf, langues = 'fra', zone }) {
  const etat = texteP('Chargement du lecteur…'); zone.replaceChildren(etat); const racine = chrome.runtime.getURL(''); let page = '';
  const lecteur = await lecteurOcr(racine, langues.split('+'), (p) => { etat.textContent = `Lecture${page} : ${Math.round(p * 100)} %`; });
  try {
    let r;
    if (pdf) r = await extrairePdfScanne(fichierOuOctets, { racine, lecteur, preparerImage, progres: (i, n) => { page = ` de la page ${i} sur ${n}`; } });
    else { const b = await createImageBitmap(fichierOuOctets, { imageOrientation: 'from-image' }); const im = preparerImage(b, b.width, b.height); const x = await lecteur.lire(im); r = { tableaux: tableauxDepuisItems(itemsDepuisMots(x.mots, im.height)), texte: x.texte, confiance: x.confiance, pages: 1, lues: 1 }; }
    const base = { type: 'image', titre: nom.replace(/\.\w+$/, ''), url: url || nom, site: '', code: `# Lu par reconnaissance de texte (OCR) dans ${uneLigne(nom)}, confiance ${Math.round(r.confiance)} %\n# À comparer à l'original : aucun code ne peut refaire cette lecture à l'identique.\n` };
    const texte = zoneTexte({ rows: 6, value: r.texte.trim(), 'aria-label': 'Texte reconnu' });
    zone.replaceChildren(texteP(`Confiance moyenne : ${Math.round(r.confiance)} %.${r.lues < r.pages ? ` ${r.lues} pages lues sur ${r.pages}.` : ''} Compare chaque chiffre à l’original.`, 'alerte'), ...r.tableaux.map((t, i) => carteTableau(t, base, { titre: t.page ? `Tableau page ${t.page}` : `Tableau ${i + 1}` })), r.tableaux.length ? '' : texteP('Aucun tableau repéré. Le texte lu est ci-dessous.'), h('details', {}, h('summary', { textContent: 'Texte reconnu' }), texte, actions(bouton('Copier le texte', () => copier(texte.value)))));
  } finally { await lecteur.fermer(); }
}
function image() {
  const zone = h('div'); const l = choixLangueOcr(); const lire = async (f) => lireParOcr(/pdf/i.test(f.type) || /\.pdf$/i.test(f.name) ? new Uint8Array(await f.arrayBuffer()) : f, { nom: f.name || 'image collée', pdf: /pdf/i.test(f.type) || /\.pdf$/i.test(f.name || ''), langues: l.value, zone });
  const boite = h('div', { className: 'depot', tabIndex: 0, onpaste: (ev) => { const f = [...ev.clipboardData.files][0]; if (f) lire(f).catch((x) => { zone.replaceChildren(texteP(x.message, 'alerte')); }); } }, h('label', {}, 'Photo, capture ou PDF scanné', champFichier('image/*,application/pdf', ([f]) => lire(f))), texteP('Tu peux aussi cliquer ici et coller une image.'));
  return [texteP('Photographie un tableau bien à plat et bien éclairé. La lecture se fait sur ton ordinateur, sans connexion.'), etiquette('Langue du document', l), boite, zone];
}
function courbe() {
  const zone = h('div'); const REPERES = [['x', 0, 'Clique sur un premier repère de l’axe horizontal'], ['x', 1, 'Clique sur un second repère de l’axe horizontal'], ['y', 0, 'Clique sur un premier repère de l’axe vertical'], ['y', 1, 'Clique sur un second repère de l’axe vertical']];
  const ouvrir = async (source, nom, url = '') => {
    const b = await createImageBitmap(source); const cv = h('canvas', { width: b.width, height: b.height, tabIndex: 0, role: 'application', 'aria-label': 'Graphique à lire. Flèches pour viser, Entrée pour poser un point.' }); const g = cv.getContext('2d'); const loupe = h('canvas', { width: 110, height: 110, className: 'loupe' }); const consigne = texteP('', 'consigne'); const suite = h('div'); const logX = h('input', { type: 'checkbox' }); const logY = h('input', { type: 'checkbox' });
    const rep = { x: [], y: [] }; let points = []; let vise = { x: b.width / 2, y: b.height / 2 }; const etape = () => rep.x.length + rep.y.length; const nx = h('input', { value: 'x' }); const ny = h('input', { value: 'y' });
    const dessin = () => {
      g.drawImage(b, 0, 0); const r = Math.max(3, b.width / 180); g.lineWidth = r / 2;
      const rond = (x, y, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.stroke(); };
      rep.x.forEach((q) => rond(q.p, q.y, '#2a78d6')); rep.y.forEach((q) => rond(q.x, q.p, '#2a78d6')); points.forEach((q) => rond(q.x, q.y, '#c23a00'));
      const l = loupe.getContext('2d'); l.imageSmoothingEnabled = false; l.fillStyle = '#fff'; l.fillRect(0, 0, 110, 110); l.drawImage(cv, vise.x - 11, vise.y - 11, 22, 22, 0, 0, 110, 110); l.strokeStyle = '#c23a00'; l.beginPath(); l.moveTo(55, 40); l.lineTo(55, 70); l.moveTo(40, 55); l.lineTo(70, 55); l.stroke();
      consigne.textContent = etape() < 4 ? `${etape() + 1} sur 4. ${REPERES[etape()][2]}, puis donne sa valeur.` : `${pluriel(points.length, 'point relevé', 'points relevés')}. Clique sur la courbe, puis termine.`;
    };
    const poser = async () => {
      if (etape() < 4) { const [axe] = REPERES[etape()]; const { x, y } = vise; const v = await dialogue({ titre: `Valeur de ce repère (axe ${axe === 'x' ? 'horizontal' : 'vertical'})`, saisie: '', ok: 'Valider' }); if (v === null) return; const n = Number(v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); if (!v || !Number.isFinite(n)) { avis('Écris un nombre, par exemple 2020 ou 12,5.'); return; } rep[axe].push(axe === 'x' ? { p: x, y, v: n } : { p: y, x, v: n }); } else points.push({ ...vise });
      dessin();
    };
    const pos = (ev) => { const r = cv.getBoundingClientRect(); vise = { x: ((ev.clientX - r.left) * b.width) / r.width, y: ((ev.clientY - r.top) * b.height) / r.height }; };
    cv.addEventListener('pointermove', (ev) => { pos(ev); dessin(); }); cv.addEventListener('click', (ev) => { pos(ev); poser(); });
    cv.addEventListener('keydown', (ev) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (d) { ev.preventDefault(); const k = ev.shiftKey ? 10 : 1; vise = { x: Math.max(0, Math.min(b.width, vise.x + d[0] * k)), y: Math.max(0, Math.min(b.height, vise.y + d[1] * k)) }; dessin(); } else if (ev.key === 'Enter') { ev.preventDefault(); poser(); } });
    zone.replaceChildren(consigne, h('div', { className: 'toile' }, cv, loupe), h('label', { className: 'case' }, logX, ' Axe horizontal logarithmique'), h('label', { className: 'case' }, logY, ' Axe vertical logarithmique'), etiquette('Nom de l’axe horizontal', nx), etiquette('Nom de l’axe vertical', ny), actions(bouton('Annuler le dernier', () => { if (points.length) points.pop(); else if (rep.y.length) rep.y.pop(); else rep.x.pop(); dessin(); }), bouton('Terminer', () => {
      if (etape() < 4) throw new Error('Pose d’abord les quatre repères.'); if (!points.length) throw new Error('Clique sur au moins un point de la courbe.'); const f = calibrer({ ...rep, logX: logX.checked, logY: logY.checked }); const pas = [Math.abs(f(1, 0)[0] - f(0, 0)[0]), Math.abs(f(0, points[0].y + 1)[1] - f(0, points[0].y)[1])];
      const l = points.map((p) => f(p.x, p.y)).sort((p, q) => p[0] - q[0]).map((p) => p.map((v, i) => String(arrondir(v, pas[i])))); suite.replaceChildren(texteP(`Valeurs approximatives : un pixel vaut environ ${nombreFr(+pas[1].toPrecision(2))} sur l’axe vertical.`, 'alerte'), carteTableau({ entetes: [nx.value || 'x', ny.value || 'y'], lignes: l, titreTableau: `Valeurs lues sur ${nom}` }, { type: 'image', titre: nom, url, site: '', code: `# Valeurs relevées à la main sur l'image « ${uneLigne(nom)} » avec Lola.\n# Repères X : ${rep.x.map((q) => q.v).join(' et ')} ; repères Y : ${rep.y.map((q) => q.v).join(' et ')}\n` }));
    }, 'fort')), suite); dessin();
  };
  return [texteP('Retrouve les valeurs d’une courbe publiée en image. Quatre repères sur les axes, puis un clic par point.'), h('div', { className: 'depot' }, h('label', {}, 'Image du graphique', champFichier('image/*', ([f]) => ouvrir(f, f.name)))), actions(bouton('Prendre la page affichée', async () => { const t = await app.onglet(); if (!t) throw new Error('Aucune page affichée.'); await ouvrir(await (await fetch(await chrome.tabs.captureVisibleTab(t.windowId, { format: 'png' }))).blob(), t.title, nettoyerUrl(t.url)); })), zone];
}
function importerTableau() {
  const zone = h('div');
  return [texteP('Ajoute un fichier que tu as déjà pour le vérifier, le croiser ou le citer avec les autres.'), h('div', { className: 'depot' }, h('label', {}, 'Fichier CSV ou Excel', champFichier('.csv,.tsv,.txt,.xlsx,.xlsm', async ([f]) => { const t = await lireTableau(f); zone.replaceChildren(carteTableau({ ...t, titreTableau: f.name.replace(/\.\w+$/, '') }, { type: 'fichier', titre: f.name, site: '', url: f.name, code: `import pandas as pd\ndf_source = pd.${/xls/i.test(f.name) ? 'read_excel' : 'read_csv'}(${py(f.name)}${/xls/i.test(f.name) ? '' : ', sep=None, engine="python"'})\n` })); }))), zone];
}

// ---------- Étudier ----------
async function passage() {
  const t = zoneTexte({ rows: 5, 'aria-label': 'Passage' }); const sortie = zoneTexte({ rows: 5, 'aria-label': 'Traduction', hidden: true }); const etat = texteP(''); const a = liste([['', 'détecter'], ...LANGUES]); const b = liste(LANGUES, await reglage('langue', 'fr'), { onchange: (ev) => chrome.storage.local.set({ langue: ev.target.value }) }); let prov = null; let langues = null;
  const source = async () => prov || (prov = await provPage());
  return [texteP('Sélectionne un passage dans la page pour le traduire, le garder avec sa source, ou en faire des cartes de révision.'), actions(bouton('Prendre la sélection', async () => { const s = await selection(); if (!s) throw new Error('Sélectionne d’abord du texte dans la page.'); t.value = s; sortie.hidden = true; sortie.value = ''; prov = null; await source(); })), t, h('div', { className: 'reglages' }, h('label', {}, 'De ', a), h('label', {}, 'vers ', b)),
    actions(bouton('Traduire', async () => { if (!t.value.trim()) throw new Error('Le passage est vide.'); const de = a.value || await detecter(t.value) || 'en'; etat.textContent = 'Préparation du traducteur…'; try { const x = await traducteur(de, b.value, (p) => { etat.textContent = `Téléchargement de la langue : ${Math.round(p * 100)} %`; }); const r = []; for (const l of t.value.split('\n')) r.push(l.trim() ? await x.traduire(l) : ''); x.fermer(); sortie.value = r.join('\n'); sortie.hidden = false; langues = [de, b.value]; etat.textContent = `Traduit de : ${nomLangue(de)}.`; } catch (x) { etat.textContent = ''; throw x; } }, 'fort'),
      bouton('Garder avec la source', async () => { if (!t.value.trim()) throw new Error('Le passage est vide.'); const e = { ...nouvelElement(null, await source()), genre: 'passage', texte: t.value.trim(), ...(sortie.value ? { traduction: sortie.value, langues } : {}) }; await db.mettreElement(e); avis(`Passage gardé : ${codePreuve(e.id)}`); await app.rafraichir(); }),
      bouton('Créer des cartes', async () => { const l = trous(t.value).filter((c) => c.reponse); if (!l.length) throw new Error('Le passage est trop court.'); const p = await source(); for (const c of l) await db.mettreCarte({ id: crypto.randomUUID(), projet: app.courant(), question: c.question, reponse: c.reponse, source: p.url, niveau: 1, prochaine: jourLocal() }); avis(`${pluriel(l.length, 'carte créée', 'cartes créées')} : relis-les dans « Cartes de révision ».`); })), etat, sortie];
}
async function revision(corps) {
  const toutes = async () => (await db.cartes()).filter((c) => c.projet === app.courant());
  const dessiner = async () => {
    const cs = await toutes(); const auj = jourLocal(); const dues = cs.filter((c) => c.question && c.prochaine <= auj); const q = h('input'); const r = h('input');
    const jeu = h('div'); let i = 0;
    const tour = () => { const c = dues[i]; if (!c) { jeu.replaceChildren(texteP(dues.length ? 'Terminé pour aujourd’hui.' : 'Rien à réviser aujourd’hui.')); return; } const rep = h('div', { hidden: true }, h('p', { className: 'reponse', textContent: c.reponse }), actions(...[['Je savais', true], ['À revoir', false]].map(([t, ok]) => bouton(t, async () => { Object.assign(c, noterCarte(c, ok)); await db.mettreCarte(c); i++; tour(); }, ok ? 'fort' : '')))); const v = bouton('Voir la réponse', () => { rep.hidden = false; v.hidden = true; }); jeu.replaceChildren(texteP(`${i + 1} sur ${dues.length}`), h('p', { className: 'question', textContent: c.question }), v, rep); };
    tour();
    corps.replaceChildren(texteP(`${pluriel(cs.length, 'carte')}, ${dues.length} à réviser aujourd’hui.`), jeu, h('details', {}, h('summary', { textContent: 'Ajouter une carte' }), etiquette('Question', q), etiquette('Réponse', r), actions(bouton('Ajouter', async () => { if (!q.value.trim() || !r.value.trim()) throw new Error('Écris la question et la réponse.'); await db.mettreCarte({ id: crypto.randomUUID(), projet: app.courant(), question: q.value.trim(), reponse: r.value.trim(), source: '', niveau: 1, prochaine: auj }); await dessiner(); }, 'fort'))),
      cs.length ? h('details', { open: cs.some((c) => !c.question) }, h('summary', { textContent: 'Relire et corriger' }), h('ul', { className: 'cartes' }, cs.map((c) => h('li', {}, h('input', { value: c.question, placeholder: 'Écris la question', 'aria-label': 'Question', onchange: (ev) => { c.question = ev.target.value.trim(); db.mettreCarte(c); } }), h('input', { value: c.reponse, 'aria-label': 'Réponse', onchange: (ev) => { c.reponse = ev.target.value.trim(); db.mettreCarte(c); } }), bouton('Retirer', async () => { await db.oterCarte(c.id); await dessiner(); }, 'lien'))))) : '',
      cs.length ? actions(bouton('Exporter pour un quiz (CSV)', () => enregistrerFichier(`\ufeff${versCsvQuiz(cs.filter((c) => c.question).map((c) => ({ ...c, lien: c.source })))}`, 'cartes-quiz.csv', 'text/csv')), bouton('Exporter pour Anki', () => enregistrerFichier(versAnki(cs.filter((c) => c.question)), 'cartes-anki.txt', 'text/plain'))) : '');
  };
  await dessiner(); return null;
}
async function glossaire(corps) {
  const dessiner = async () => {
    const g = await reglage('glossaire', []); const terme = h('input'); const trad = h('input'); const def = h('input'); const cherche = h('input', { type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher un terme' }); const ul = h('ul', { className: 'cartes' });
    const lister = () => ul.replaceChildren(...g.filter((x) => plat(`${x.terme} ${x.traduction} ${x.definition}`).includes(plat(cherche.value))).slice(0, 200).map((x) => h('li', {}, h('strong', { textContent: x.terme }), h('span', { textContent: [x.traduction, x.definition].filter(Boolean).join(' · ') }), x.url ? lien(x.url, 'source') : null, bouton('Retirer', async () => { await chrome.storage.local.set({ glossaire: g.filter((y) => y.id !== x.id) }); await dessiner(); }, 'lien'))));
    cherche.addEventListener('input', lister); lister();
    corps.replaceChildren(texteP('Tes termes sont soulignés sur toutes les pages. Passe la souris dessus pour voir leur sens.'), h('label', { className: 'case' }, h('input', { type: 'checkbox', checked: await reglage('glossaireActif', true), onchange: (ev) => chrome.storage.local.set({ glossaireActif: ev.target.checked }) }), ' Souligner mes termes dans les pages'), actions(bouton('Prendre la sélection', async () => { terme.value = (await selection()).slice(0, 80); if (!terme.value) throw new Error('Sélectionne d’abord un mot dans la page.'); })), etiquette('Terme', terme), etiquette('Traduction', trad), etiquette('Définition', def),
      actions(bouton('Traduire', async () => { if (!terme.value) throw new Error('Écris d’abord le terme.'); const vers = await reglage('langue', 'fr'); const x = await traducteur(await detecter(terme.value) || 'en', vers); trad.value = await x.traduire(terme.value); x.fermer(); }), bouton('Garder le terme', async () => { const t = uneLigne(terme.value); if (t.length < 2) throw new Error('Le terme est trop court.'); if (!trad.value.trim() && !def.value.trim()) throw new Error('Ajoute une traduction ou une définition.'); const p = await provPage(); await chrome.storage.local.set({ glossaire: [{ id: crypto.randomUUID(), terme: t, traduction: trad.value.trim(), definition: def.value.trim(), url: /^https?:/.test(p.url) ? p.url : '', titre: p.titre }, ...g.filter((x) => plat(x.terme) !== plat(t))] }); await dessiner(); avis('Terme gardé'); }, 'fort')), g.length ? cherche : '', ul, g.length ? actions(bouton('Exporter (CSV)', () => enregistrerFichier(`\ufeff${versCsv({ entetes: ['terme', 'traduction', 'definition', 'source'], lignes: g.map((x) => [x.terme, x.traduction, x.definition, x.url]) })}`, 'glossaire.csv', 'text/csv'))) : '');
  };
  await dessiner(); return null;
}
const CHAMPS = [['objectif', 'Objectif'], ['methode', 'Méthode'], ['resultats', 'Résultats'], ['limites', 'Limites']];
export function champsLecture(l, change = () => {}) { return CHAMPS.map(([k, n]) => h('label', { className: 'ligne' }, n, zoneTexte({ value: l[k] || '', onchange: (ev) => { l[k] = ev.target.value.trim(); change(); } }))); }
function lecture() {
  const zone = h('div');
  return [texteP('Lola relève dans l’article les phrases qui parlent d’objectif, de méthode, de résultats et de limites. Corrige-les avec tes mots.'), actions(bouton('Préparer la fiche de cette page', async () => {
    const t = await app.onglet(); if (!/^https?:/.test(t?.url || '')) throw new Error('Ouvre d’abord un article.'); let texte = ''; let prov = await provPage();
    const r = (await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => ({ pdf: document.contentType === 'application/pdf', t: (document.querySelector('article,main,[role=main]') || document.body).innerText.slice(0, 400000) }) }).catch(() => []))[0]?.result;
    if (!r || r.pdf) { const x = await extrairePdf(new Uint8Array(await (await fetch(t.url, { credentials: 'include' })).arrayBuffer()), { racine: chrome.runtime.getURL(''), maxPages: 60 }); if (x.scanne) throw new Error('Ce PDF est scanné : passe d’abord par « Lire une image ou un PDF scanné ».'); texte = x.texte; prov = { ...prov, type: 'pdf', ...(x.meta.titre ? { titre: x.meta.titre } : {}), ...(x.meta.auteurs ? { auteurs: x.meta.auteurs } : {}), publie: x.meta.publie || prov.publie }; } else texte = r.t;
    const l = proposerLecture(texte); const trouves = Object.values(l).filter(Boolean).length;
    zone.replaceChildren(h('h3', { textContent: prov.titre }), texteP(trouves ? 'Phrases reprises telles quelles : relis et complète.' : 'Aucune phrase repérée : remplis la fiche toi-même.', trouves ? 'meta' : 'alerte'), ...champsLecture(l), actions(bouton('Garder la fiche', async () => { const e = { ...nouvelElement(null, prov), genre: 'lecture', lecture: l }; await db.mettreElement(e); if (!r?.pdf && r && await reglage('temoin', true)) await garderTemoin(e.id, t).catch(() => {}); avis(`Fiche gardée : ${codePreuve(e.id)}`); await app.rafraichir(); }, 'fort')));
  }, 'fort')), zone];
}

// ---------- Collecter ----------
function fichiersDePage() {
  const zone = h('div'); const mo = (n) => (n ? `${(n / 1e6).toLocaleString('fr', { maximumFractionDigits: n < 1e6 ? 2 : 1 })} Mo` : 'poids inconnu');
  return [texteP('Tous les rapports et jeux de données liés à cette page, avec leur poids et leur date, avant de dépenser ta connexion.'), actions(bouton('Lister les fichiers', async () => {
    const t = await app.onglet(); if (!/^https?:/.test(t?.url || '')) throw new Error('Ouvre d’abord un site.');
    const l = (await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => { const m = new Map(); for (const a of document.querySelectorAll('a[href]')) { const u = a.href.split('#')[0]; const x = /\.(pdf|csv|tsv|xlsx?|ods|json|geojson|zip|docx?|dta|sav|parquet)(?:$|\?)/i.exec(u); if (!/^https?:/.test(u) || !x || m.has(u)) continue; const z = a.closest('li,tr,article,p,div'); m.set(u, { url: u, type: x[1].toUpperCase(), titre: (a.textContent.replace(/\s+/g, ' ').trim() || a.title || decodeURIComponent(u.split('/').pop())).slice(0, 160), date: /\b\d{1,2}[/ .-](?:\d{1,2}|[a-zéû]{3,9}\.?)[/ .-]\d{4}\b|\b(?:19|20)\d\d\b/i.exec((z?.textContent || '').slice(0, 400))?.[0] || '' }); } return [...m.values()].slice(0, 150); } }))[0].result;
    if (!l.length) { zone.replaceChildren(texteP('Aucun fichier lié à cette page.')); return; }
    const total = texteP(`${pluriel(l.length, 'fichier')}. Lecture des poids…`); const ul = h('ul', { className: 'fichiers' }); zone.replaceChildren(total, ul); const suite = [...l]; let somme = 0;
    const tirer = async () => { for (let f = suite.shift(); f; f = suite.shift()) { const info = h('span', { className: 'meta', textContent: [f.type, f.date].filter(Boolean).join(' · ') }); const u = f.url; ul.append(h('li', {}, lien(u, f.titre), info, bouton('Télécharger', async () => { await chrome.downloads.download({ url: u }); avis('Téléchargement lancé'); }, 'lien'))); try { const r = await fetch(u, { method: 'HEAD', credentials: 'include', signal: AbortSignal.timeout(8000) }); const n = Number(r.ok && r.headers.get('content-length')); const m = r.headers.get('last-modified'); somme += n || 0; info.textContent = [f.type, mo(n), f.date || (m ? new Date(m).toLocaleDateString('fr') : '')].filter(Boolean).join(' · '); } catch { info.textContent += ' · poids inconnu'; } } };
    await Promise.all([tirer(), tirer(), tirer(), tirer()]); total.textContent = `${pluriel(l.length, 'fichier')}, ${mo(somme)} au total pour ceux dont le poids est connu.`;
  }, 'fort')), zone];
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
/** Visite des pages une par une, en respectant robots.txt et une pause entre deux pages du même site. */
async function visiter(urls, etat, stop, f) {
  const robots = new Map(); let faites = 0; const refus = [];
  for (const [i, u] of urls.entries()) {
    if (stop.oui) break; const o = new URL(u).origin;
    if (!robots.has(o)) robots.set(o, await fetch(`${o}/robots.txt`, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.text() : '')).catch(() => ''));
    if (!robotsAutorise(robots.get(o), u)) { refus.push(`${u} : le site ne souhaite pas de lecture automatique`); continue; }
    etat.textContent = `Page ${i + 1} sur ${urls.length}…`;
    try { await f(await lirePage(u, { temoin: true }), u); faites++; } catch (e) { refus.push(`${u} : ${e.message}`); }
    if (i < urls.length - 1 && !stop.oui) await attendre(attenteRobots(robots.get(o)));
  }
  etat.textContent = `${pluriel(faites, 'page lue', 'pages lues')} sur ${urls.length}.`; return refus;
}
const listeRefus = (r) => (r.length ? h('ul', {}, r.map((x) => h('li', { className: 'meta', textContent: x }))) : '');
const boutonStop = (stop) => bouton('Arrêter', () => { stop.oui = true; avis('Arrêt après la page en cours'); });
function horsLigne() {
  const t = zoneTexte({ rows: 5, placeholder: 'Une adresse par ligne', 'aria-label': 'Adresses' }); const zone = h('div'); const etat = texteP('');
  return [texteP(`Prépare tes lectures quand tu as du wifi. Lola garde le texte et les tableaux de chaque page (${MAX_PAGES} au plus) : tout reste lisible sans connexion.`), t, actions(bouton('Ajouter la page ouverte', async () => { const x = await app.onglet(); if (/^https?:/.test(x?.url || '')) t.value = `${t.value.trim()}\n${x.url}`.trim(); }), bouton('Ajouter tous mes onglets', async () => { const x = await chrome.tabs.query({ currentWindow: true }); t.value = [...new Set([...t.value.split('\n'), ...x.map((y) => y.url)])].filter((u) => /^https?:/.test(u)).join('\n'); }), bouton('Tout préparer', async () => {
    const l = adresses(t.value); if (!l.length) throw new Error('Colle au moins une adresse qui commence par https://'); const stop = {}; zone.replaceChildren(actions(boutonStop(stop))); const projet = app.courant();
    const refus = await visiter(l, etat, stop, async (p, u) => {
      const base = { type: 'web', ...p.meta, url: nettoyerUrl(u), consulte: maintenant() }; const e = { ...nouvelElement(null, base), projet, genre: 'page', texte: p.temoin?.texte || '' }; await db.mettreElement(e); if (p.temoin) { const { sha256 } = await import('../src/lib/texte.js'); await db.mettreTemoin({ id: e.id, html: p.temoin.html, texte: p.temoin.texte, image: '', date: new Date().toISOString(), sha256: await sha256(p.temoin.html) }); }
      const { codeExtraction, empreinte } = await import('../src/lib/exports.js'); for (const x of p.tableaux.slice(0, 20)) { const d = { entetes: x.entetes, lignes: x.lignes }; const pr = { ...base, titreTableau: x.titreTableau, selecteur: x.selecteur, urlExtraction: x.cadre || u, sha256: await empreinte(d) }; pr.code = codeExtraction(pr); await db.mettreElement({ ...nouvelElement(d, pr), projet }); }
    });
    zone.replaceChildren(listeRefus(refus)); await app.rafraichir();
  }, 'fort')), etat, zone];
}
async function recette() {
  const ts = (await tableauxGardes()).filter((e) => e.provenance.type === 'web' && e.provenance.selecteur); if (!ts.length) throw new Error('Garde d’abord un tableau pris sur une page web : il servira de modèle.');
  const m = liste(ts.map((e) => [e.id, nomTableau(e)])); const t = zoneTexte({ rows: 4, placeholder: 'https://site.org/annee/2020\nhttps://site.org/liste?page={1-10}', 'aria-label': 'Pages à lire' }); const etat = texteP(''); const zone = h('div');
  return [texteP(`Refais la même extraction sur des pages semblables, ${MAX_PAGES} au plus. Écris {1-10} pour une suite de pages. Lola attend entre deux pages et respecte les règles du site.`), etiquette('Tableau modèle', m), t, actions(bouton('Lancer la recette', async () => {
    const e = ts.find((x) => x.id === m.value); const l = adresses(t.value); if (!l.length) throw new Error('Colle au moins une adresse qui commence par https://'); const modele = e.origine || e.donnees; const stop = {}; zone.replaceChildren(actions(boutonStop(stop))); const lus = []; const p = e.provenance;
    const refus = await visiter(l, etat, stop, async (pg, u) => { const commun = (x) => x.entetes.filter((y) => modele.entetes.includes(y)).length / modele.entetes.length; const x = pg.tableaux.find((y) => y.selecteur === p.selecteur && (commun(y) >= 0.5 || y.entetes.length === modele.entetes.length)) || [...pg.tableaux].sort((a, b) => commun(b) - commun(a)).find((y) => commun(y) >= 0.5); if (!x) throw new Error('tableau semblable introuvable'); lus.push({ t: { entetes: commun(x) >= 0.5 ? x.entetes : modele.entetes, lignes: commun(x) >= 0.5 ? x.lignes : [x.entetes, ...x.lignes] }, source: u }); });
    const titre = `${p.titreTableau || p.titre} (${pluriel(lus.length, 'page')})`;
    zone.replaceChildren(listeRefus(refus), lus.length ? carteTableau({ ...empiler(lus), titreTableau: titre }, provCalcul(p.titre, `# Recette Lola : même tableau lu sur ${lus.length} pages\nimport time\nfrom io import StringIO\nimport pandas as pd\nimport requests\nfrom bs4 import BeautifulSoup\n\nSELECTEUR = ${py(p.selecteur)}\nPAGES = [\n${lus.map((x) => `    ${py(x.source)},`).join('\n')}\n]\nmorceaux = []\nfor url in PAGES:\n    r = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=60)\n    r.raise_for_status()\n    tableau = BeautifulSoup(r.content, "lxml").select_one(SELECTEUR)\n    if tableau is not None:\n        morceaux.append(pd.read_html(StringIO(str(tableau)))[0].assign(Source=url))\n    time.sleep(3)\ndf_source = pd.concat(morceaux, ignore_index=True)\n`, { site: p.site, url: p.url })) : '');
  }, 'fort')), etat, zone];
}
async function veille(corps) {
  const FREQ = [['60', 'toutes les heures'], ['360', 'toutes les 6 heures'], ['1440', 'une fois par jour']];
  const dessiner = async () => {
    const v = await reglage('veilles', []); const mot = h('input', { placeholder: 'Facultatif, ex. : appel d’offres' }); const freq = liste(FREQ, '360'); const maj = (id, x) => reglage('veilles', []).then((l) => chrome.storage.local.set({ veilles: l.map((y) => (y.id === id ? { ...y, ...x } : y)) }));
    corps.replaceChildren(texteP('Lola relit les pages choisies quand le navigateur est ouvert et te prévient d’un changement : prix, appels d’offres, résultats.'), etiquette('Prévenir seulement si le changement contient', mot), etiquette('Relire', freq), actions(bouton('Suivre la page ouverte', async () => { const t = await app.onglet(); if (!/^https?:/.test(t?.url || '')) throw new Error('Ouvre d’abord la page à suivre.'); if (v.length >= 30) throw new Error('30 pages suivies au plus.'); if (v.some((x) => x.url === t.url)) throw new Error('Cette page est déjà suivie.'); const r = await chrome.runtime.sendMessage({ type: 'veille-ajouter', url: t.url, titre: t.title, mot: mot.value.trim(), minutes: Number(freq.value) }); if (r?.erreur) throw new Error(r.erreur); await dessiner(); avis('Page suivie'); }, 'fort'), v.length ? bouton('Relire maintenant', async () => { await chrome.runtime.sendMessage({ type: 'veille-relire' }); await dessiner(); }) : ''),
      h('ul', { className: 'cartes' }, v.map((x) => h('li', {}, lien(x.url, x.titre), h('span', { className: 'meta', textContent: [`Lue le ${new Date(x.lu).toLocaleString('fr')}`, x.mot ? `mot suivi : ${x.mot}` : '', x.erreur || ''].filter(Boolean).join(' · ') }), x.changement ? h('details', { open: !x.changement.vu, ontoggle: () => { if (!x.changement.vu) { x.changement.vu = true; maj(x.id, { changement: x.changement }); } } }, h('summary', { textContent: `Changée le ${new Date(x.changement.date).toLocaleString('fr')}` }), h('ul', { className: 'diff' }, x.changement.retraits.map((y) => h('li', { className: 'moins', textContent: `− ${y}` })), x.changement.ajouts.map((y) => h('li', { className: 'plus', textContent: `+ ${y}` })))) : null, bouton('Ne plus suivre', async () => { await chrome.storage.local.set({ veilles: (await reglage('veilles', [])).filter((y) => y.id !== x.id) }); await dessiner(); }, 'lien')))), texteP('Seul le texte présent dans la page à son chargement est suivi, sans tes connexions aux sites.'));
  };
  await dessiner(); return null;
}
async function atlas(corps) {
  const base = await (await fetch('../src/donnees/atlas.json')).json();
  const dessiner = async () => {
    const perso = await reglage('atlasPerso', []); const c = h('input', { type: 'search', placeholder: 'santé, Cameroun, emploi…', 'aria-label': 'Chercher dans l’atlas' }); const ul = h('ul', { className: 'cartes' }); const champs = Object.fromEntries(['nom', 'zone', 'themes', 'description'].map((k) => [k, h('input')])); const url = h('input', { type: 'url', placeholder: 'https://' });
    const lister = () => { const mots = plat(c.value).split(/\s+/).filter(Boolean); ul.replaceChildren(...[...perso.map((x) => ({ ...x, perso: true })), ...base.sources].filter((x) => { const t = plat([x.nom, x.zone, ...x.themes, x.description].join(' ')); return mots.every((m) => t.includes(m)); }).map((x) => h('li', {}, lien(x.url, x.nom), h('span', { textContent: x.description }), h('span', { className: 'meta', textContent: `${x.zone} · ${x.themes.join(', ')}${x.perso ? ' · ajoutée par toi' : ''}` }), x.perso ? bouton('Retirer', async () => { await chrome.storage.local.set({ atlasPerso: perso.filter((y) => y.url !== x.url) }); await dessiner(); }, 'lien') : null))); };
    c.addEventListener('input', lister); lister();
    corps.replaceChildren(texteP(`${base.sources.length} sources publiques pour travailler sur l’Afrique. Liste vérifiée le ${new Date(base.version).toLocaleDateString('fr')}.`), c, ul, h('details', {}, h('summary', { textContent: 'Ajouter une source' }), etiquette('Nom', champs.nom), etiquette('Adresse', url), etiquette('Pays ou zone', champs.zone), etiquette('Thèmes, séparés par des virgules', champs.themes), etiquette('Description', champs.description), actions(bouton('Ajouter', async () => { if (!champs.nom.value.trim() || !/^https?:\/\/\S+\.\S+/.test(url.value)) throw new Error('Il faut un nom et une adresse valide.'); await chrome.storage.local.set({ atlasPerso: [{ nom: champs.nom.value.trim(), url: url.value.trim(), zone: champs.zone.value.trim(), themes: champs.themes.value.split(',').map((x) => x.trim()).filter(Boolean), description: champs.description.value.trim() }, ...perso.filter((x) => x.url !== url.value.trim())] }); await dessiner(); }, 'fort'))), perso.length ? actions(bouton('Exporter mes sources pour la communauté', () => enregistrerFichier(JSON.stringify({ sources: perso }, null, 2), 'atlas-contributions.json', 'application/json'))) : '');
  };
  await dessiner(); return null;
}
function lireFormulaire(valeurs = null) {
  const c = [...document.querySelectorAll('input,textarea,select')].filter((e) => { const r = e.getBoundingClientRect(); return !e.disabled && !e.readOnly && r.width > 0 && r.height > 0 && !['checkbox', 'radio', 'range', 'color'].includes(e.type); });
  if (!valeurs) return c.map((e, i) => ({ i, type: e.type || e.localName, nom: e.name || '', id: e.id || '', auto: e.autocomplete || '', label: ([...(e.labels || [])].map((l) => l.textContent).join(' ') || e.getAttribute('aria-label') || document.getElementById(e.getAttribute('aria-labelledby') || '')?.textContent || e.placeholder || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 120) }));
  let n = 0; for (const [i, v] of valeurs) {
    const e = c[i]; if (!e || /password|file|hidden/.test(e.type) || /^cc-/.test(e.autocomplete)) continue; let x = v;
    if (e.localName === 'select') { const o = [...e.options].find((y) => [y.text.trim().toLowerCase(), y.value.toLowerCase()].includes(String(v).trim().toLowerCase())); if (!o) continue; x = o.value; }
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.style.outline = '2px solid #ff5000'; n++;
  } return n;
}
async function formulaire() {
  const ts = await tableauxGardes(); const m = liste(ts.map((e) => [e.id, nomTableau(e)])); const zone = h('div'); let rang = 0;
  return [texteP('Une ligne de ton tableau remplit le formulaire ouvert. Tu relis et tu envoies toi-même : Lola n’envoie jamais rien et ignore les mots de passe et les cartes bancaires.'), etiquette('Tableau (importe un Excel si besoin)', m), actions(bouton('Associer les champs', async () => {
    const tab = await app.onglet(); if (!/^https?:/.test(tab?.url || '')) throw new Error('Ouvre d’abord la page du formulaire.'); const d = preparer(ts.find((e) => e.id === m.value).donnees, { ...ts.find((e) => e.id === m.value).options, nombres: 'texte' });
    const champs = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: lireFormulaire }))[0].result.filter((c) => permis(c) && !/^cc-/.test(c.auto)); if (!champs.length) throw new Error('Aucun champ à remplir sur cette page.'); const paires = apparier(d.entetes, champs); const choix = new Map(); rang = 0;
    const apercuLigne = texteP(''); const maj = () => { apercuLigne.textContent = `Ligne ${rang + 1} sur ${d.lignes.length} : ${d.lignes[rang].slice(0, 4).join(', ')}`; };
    zone.replaceChildren(...champs.map((c) => { const s = liste([['', 'ne pas remplir'], ...d.entetes.map((e, i) => [String(i), e])], c.i in paires ? String(paires[c.i]) : ''); choix.set(c.i, s); return etiquette(c.label || c.nom || `Champ ${c.i + 1}`, s); }), apercuLigne, actions(bouton('Ligne précédente', () => { rang = Math.max(0, rang - 1); maj(); }), bouton('Ligne suivante', () => { rang = Math.min(d.lignes.length - 1, rang + 1); maj(); }), bouton('Remplir', async () => { const v = [...choix].filter(([, s]) => s.value !== '').map(([i, s]) => [i, d.lignes[rang][Number(s.value)] ?? '']); const actuel = await app.onglet(); if (actuel?.id !== tab.id || actuel.url !== tab.url) throw new Error('La page a changé : associe de nouveau les champs.'); const n = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: lireFormulaire, args: [v] }))[0].result; avis(`${pluriel(n, 'champ rempli', 'champs remplis')}. Relis avant d’envoyer.`); }, 'fort'))); maj();
  }, 'fort')), zone];
}

// ---------- Partager ----------
async function partager() {
  const p = (await db.projets()).find((x) => x.id === app.courant()); const consignes = zoneTexte({ rows: 4, value: p.consignes || '', placeholder: 'Pour un cours : ce que les étudiants doivent faire avec ces données' }); const temoins = h('input', { type: 'checkbox', checked: true }); const cartes = h('input', { type: 'checkbox', checked: true });
  return [texteP('Un seul fichier avec les données, les preuves et les consignes. Envoie-le par WhatsApp ou sur clé USB : la personne l’ouvre dans Lola, et vos bibliothèques fusionnent sans doublon.'), etiquette('Consignes (facultatif)', consignes), h('label', { className: 'case' }, temoins, ' Inclure les copies témoins. Décoche si tu as gardé des pages privées.'), h('label', { className: 'case' }, cartes, ' Inclure les cartes de révision'),
    actions(bouton('Créer le fichier .lola', async () => { p.consignes = consignes.value.trim(); await db.mettreProjet(p); const e = await duProjet(); if (!e.length) throw new Error('Ce projet est vide.'); const ids = new Set(e.map((x) => x.id)); const o = { format: 'lola', version: 2, projets: [{ ...p, question: '' }], elements: e, temoins: temoins.checked ? (await db.temoins()).filter((w) => ids.has(w.id)) : [], cartes: cartes.checked ? (await db.cartes()).filter((c) => c.projet === p.id).map((c) => ({ ...c, niveau: 1, prochaine: '' })) : [] }; enregistrerFichier(zipSync({ 'lola.json': strToU8(JSON.stringify(o)) }), `${slug(p.nom)}.lola`, 'application/octet-stream'); await app.rafraichir(); }, 'fort')), etiquette('Ouvrir un fichier reçu', champFichier('.lola,.json,.zip', ([f]) => ouvrirLola(f)))];
}
export async function lireLola(f) {
  if (f.size > 300e6) throw new Error('Fichier trop lourd.'); const o = new Uint8Array(await f.arrayBuffer()); let texte;
  try { texte = o[0] === 0x50 && o[1] === 0x4b ? strFromU8(unzipSync(o, { filter: (x) => { if (x.originalSize > 600e6) throw new Error('trop lourd'); return x.name === 'lola.json'; } })['lola.json']) : new TextDecoder().decode(o); texte = JSON.parse(texte); } catch { throw new Error('Ce fichier n’est pas un fichier Lola.'); }
  return db.validerSauvegarde(texte);
}
export async function ouvrirLola(f) {
  const lui = await lireLola(f); const moi = { projets: await db.projets(), elements: await db.elements() }; const r = db.fusionner(moi, lui); const connus = new Set((await db.temoins()).map((w) => w.id)); const ids = new Set([...moi.elements, ...r.elements].map((e) => e.id)); const mes = new Set((await db.cartes()).map((c) => c.id));
  await db.importer({ projets: r.projets, elements: r.elements, temoins: lui.temoins.filter((w) => !connus.has(w.id) && ids.has(w.id)), cartes: lui.cartes.filter((c) => !mes.has(c.id)) });
  await app.changerProjet(lui.projets[0]?.id); avis(`Fusion terminée : ${pluriel(r.ajoutes, 'nouvel élément', 'nouveaux éléments')}, ${r.misAJour} mis à jour, ${pluriel(r.doublons, 'doublon évité', 'doublons évités')}.${r.ecarts ? ` ${pluriel(r.ecarts, 'élément diffère', 'éléments diffèrent')} de ta version : la version reçue est gardée à part, la tienne n’a pas changé.` : ''}`);
}
async function dossierClaude() {
  const p = (await db.projets()).find((x) => x.id === app.courant()); const q = zoneTexte({ rows: 4, value: p.question || '', placeholder: 'Ex. : compare l’accès à l’eau entre régions et propose un plan de chapitre' });
  const faire = async () => { p.question = q.value.trim(); await db.mettreProjet(p); const e = (await duProjet()).filter((x) => x.genre !== 'modele').reverse(); if (!e.length) throw new Error('Ce projet est vide.'); return e; };
  return [texteP('Tout le projet dans un format prêt pour Claude : ta question, les données, les sources et la consigne de citer chaque chiffre.'), etiquette('Ta question', q), actions(bouton('Télécharger le dossier', async () => { const e = await faire(); const f = { 'contexte.md': strToU8(contexteClaude(p, e)), 'references.bib': strToU8(e.map((x) => bibtex(x.provenance)).join('\n')) }; for (const x of e) if (x.donnees) f[`donnees/${codePreuve(x.id)}.csv`] = strToU8(versCsv(preparer(x.donnees, x.options))); enregistrerFichier(zipSync(f), `contexte-${slug(p.nom)}.zip`, 'application/zip'); }, 'fort'), bouton('Copier le texte', async () => copier(contexteClaude(p, await faire(), 30))))];
}
function zotero() {
  const ris = async () => { const e = await duProjet(); const v = new Map(e.filter((x) => x.provenance.type !== 'calcul').map((x) => [x.provenance.doi || x.provenance.url || x.id, versRis({ ...x.provenance, titreTableau: '' })])); if (!v.size) throw new Error('Ce projet ne contient aucune source.'); return { n: v.size, t: [...v.values()].join('\r\n') }; };
  return [texteP('Envoie toute la bibliographie du projet d’un coup. Zotero doit être ouvert sur cet ordinateur.'), actions(bouton('Envoyer à Zotero', async () => { const { n, t } = await ris(); let r; try { r = await fetch(`http://127.0.0.1:23119/connector/import?session=${crypto.randomUUID()}`, { method: 'POST', headers: { 'Content-Type': 'application/x-research-info-systems', 'X-Zotero-Connector-API-Version': '3' }, body: t }); } catch { throw new Error('Zotero ne répond pas. Ouvre-le, ou télécharge le fichier RIS.'); } if (!r.ok) throw new Error(`Zotero a refusé l’envoi (${r.status}). Télécharge le fichier RIS.`); avis(`${pluriel(n, 'référence envoyée', 'références envoyées')} à Zotero`); }, 'fort'), bouton('Télécharger en RIS', async () => enregistrerFichier((await ris()).t, `${slug(app.nomProjet())}.ris`, 'application/x-research-info-systems'))), texteP('Le fichier RIS s’ouvre aussi dans Mendeley et EndNote.')];
}

const GROUPES = [
  ['Prouver', [['Retrouver une preuve', retrouver], ['Vérifier mon mémoire', verifierMemoire], ['Trouver la source d’un chiffre', detecteur], ['Comparer deux sources', reconciliateur]]],
  ['Analyser', [['Croiser ou empiler des tableaux', fusion], ['Lire une image ou un PDF scanné', image], ['Lire les valeurs d’un graphique', courbe], ['Importer un CSV ou un Excel', importerTableau]]],
  ['Étudier', [['Traduire ou garder un passage', passage], ['Fiche de lecture d’un article', lecture], ['Cartes de révision', revision], ['Glossaire personnel', glossaire]]],
  ['Collecter', [['Fichiers et rapports de la page', fichiersDePage], ['Préparer des pages hors ligne', horsLigne], ['Refaire une extraction sur plusieurs pages', recette], ['Suivre une page', veille], ['Atlas des données ouvertes', atlas], ['Remplir un formulaire', formulaire]]],
  ['Partager', [['Projet partagé ou paquet de cours', partager], ['Dossier pour Claude', dossierClaude], ['Bibliographie vers Zotero', zotero]]],
];
/** Les outils dépendent du projet : on les redessine quand il change. */
export const montrerOutils = (zone) => zone.replaceChildren(...GROUPES.flatMap(([g, l]) => [h('h2', { textContent: g }), h('div', { className: 'groupe' }, l.map(([t, f]) => repli(t, f, 'outil')))]));

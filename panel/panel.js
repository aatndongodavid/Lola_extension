import * as db from '../src/lib/base.js';
import { preparer, versCsv, versPandas, slug, zipSync, strToU8 } from '../src/lib/exports.js';
import { apa, apaSegments, bibtex, cleBibtex, jourLocal, nettoyerUrl } from '../src/lib/provenance.js';
import { urlVideo, titreVideo, duree, minutage, plansTries, texteRythme, brief, fichiersModele } from '../src/lib/modele.js';
import { extrairePdf } from '../src/lib/pdf.js';
import { codePreuve, celluleRef } from '../src/lib/preuve.js';
import { versRis } from '../src/lib/biblio.js';
import { nomLangue } from '../src/lib/traduire.js';
import { echapper, plat, temoinSur } from '../src/lib/texte.js';
import { app, $, h, bouton, avis, dialogue, enregistrerFichier, copier, maintenant, pluriel, texteP, etiquette, liste as choixListe, lien, repli, reglage } from './commun.js';
import { carteTableau, espaceTableau, exporteurs, blocPreuve } from './tableau.js';
import { montrerOutils, champsLecture, lireParOcr, ouvrirLola } from './outils.js';

// ---------- Projets ----------
let projets = []; let courant = '';
async function chargerProjets() {
  projets = await db.projets();
  if (!projets.length) { await db.mettreProjet({ id: crypto.randomUUID(), nom: 'Mon premier projet', cree: new Date().toISOString() }); projets = await db.projets(); }
  courant = (await chrome.storage.local.get('projet')).projet;
  if (!projets.some((p) => p.id === courant)) courant = projets[0].id;
  $('projet').replaceChildren(...projets.map((p) => h('option', { value: p.id, textContent: p.nom, selected: p.id === courant })));
}
const nomProjet = () => projets.find((p) => p.id === courant).nom;
async function choisir(id) { courant = id; await chrome.storage.local.set({ projet: id }); await chargerProjets(); await listerBiblio(); await montrerVideos(); montrerOutils($('v-outils')); }

// ---------- Tableaux ----------
const montrerTableaux = (liste, base) => $('tableaux').replaceChildren(...(liste.length ? [h('h2', { textContent: pluriel(liste.length, 'tableau', 'tableaux') }), ...liste.map((t) => carteTableau(t, base(t), { tab: base(t).type === 'web' ? onglet : null }))] : []));

// ---------- Page active ----------
const enOnglet = new URLSearchParams(location.search).has('grand');
let onglet = null; let tour = 0; let metaPage = {}; let avecVideo = false;
const ongletActif = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

async function analyser() {
  if (enOnglet) return;
  const moi = ++tour;
  onglet = await ongletActif();
  metaPage = {}; avecVideo = false;
  $('ou').textContent = onglet?.title || 'Aucune page';
  $('tableaux').replaceChildren(); await montrerVideos();
  const u = onglet?.url || '';
  if (!/^(https?|file):/.test(u)) { $('etat').textContent = 'Cette page est protégée par le navigateur. Ouvre un site web ou un PDF.'; return; }
  $('etat').textContent = 'Recherche des tableaux…';
  let cadres = [];
  try { cadres = (await chrome.scripting.executeScript({ target: { tabId: onglet.id, allFrames: true }, files: ['/src/extraire-page.js'] })).map((r) => ({ ...r.result, principal: r.frameId === 0 })).filter((r) => r.url); } catch (e) { console.info('Page non lisible', e.message); }
  if (moi !== tour) return;
  const page = cadres.find((c) => c.principal);
  if (page?.pdf || /\.pdf$/i.test(new URL(u).pathname)) return analyserPdfUrl(u, moi);
  if (!page) {
    $('etat').textContent = u.startsWith('file:') ? 'Pour lire les fichiers locaux, active « Autoriser l’accès aux URL de fichier » dans les détails de l’extension.' : 'Le navigateur ne laisse pas lire cette page.';
    return;
  }
  metaPage = page.meta;
  avecVideo = cadres.some((c) => c.video);
  if (avecVideo) await montrerVideos();
  const url = nettoyerUrl(u);
  const liste = cadres.flatMap((c) => c.tableaux.map((t) => ({ ...t, cadre: /^https?:/.test(c.url) ? c.url : '' })));
  $('etat').textContent = liste.length ? '' : 'Aucun tableau sur cette page. S’il apparaît après un clic ou un défilement, affiche-le puis relance l’analyse.';
  montrerTableaux(liste, (t) => ({ type: 'web', ...page.meta, url, urlExtraction: t.cadre || url }));
}
async function analyserPdfUrl(u, moi) {
  $('etat').textContent = 'Ouverture du PDF…';
  try {
    const r = await fetch(u, { credentials: 'include' });
    if (!r.ok) throw new Error(`le site répond ${r.status}`);
    await traiterPdf(new Uint8Array(await r.arrayBuffer()), nettoyerUrl(u), decodeURIComponent(u.split(/[?#]/)[0].split('/').pop()), moi);
  } catch (e) {
    console.error(e);
    if (moi === tour) $('etat').textContent = `PDF illisible (${e.message}). Enregistre-le sur l’ordinateur puis ouvre-le ci-dessous.`;
  }
}
async function traiterPdf(octets, url, nom, moi) {
  const copie = octets.slice(); // pdf.js vide le tampon qu'on lui donne
  const r = await extrairePdf(octets, { racine: chrome.runtime.getURL(''), progres: (i, n) => { if (moi === tour) $('etat').textContent = `Lecture de la page ${i} sur ${n}…`; } });
  if (moi !== tour) return;
  const limite = r.lues < r.pages ? ` Seules les ${r.lues} premières pages sur ${r.pages} ont été lues.` : '';
  $('etat').textContent = (r.scanne ? 'Ce PDF est scanné : il ne contient que des images.'
    : r.tableaux.length ? 'Tableaux repérés par alignement du texte : compare l’aperçu au PDF avant de t’en servir.' : 'Aucun tableau repéré dans ce PDF.') + limite;
  let site = ''; try { site = /^https?:/.test(url) ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { /* fichier local */ }
  metaPage = { titre: r.meta.titre || nom.replace(/\.pdf$/i, ''), auteurs: r.meta.auteurs, publie: r.meta.publie, site };
  montrerTableaux(r.tableaux, () => ({ type: 'pdf', ...metaPage, url }));
  if (r.scanne) {
    const zone = h('div'); const l = choixListe([['fra', 'français'], ['eng', 'anglais'], ['fra+eng', 'français et anglais']]);
    $('tableaux').replaceChildren(h('article', { className: 'carte' }, h('h3', { textContent: 'Lire ce PDF scanné' }), texteP('Lola peut reconnaître le texte des 20 premières pages, sur ton ordinateur. Compte quelques secondes par page.'), etiquette('Langue du document', l), h('div', { className: 'actions' }, bouton('Lancer la lecture', () => lireParOcr(copie, { nom, url, pdf: true, langues: l.value, zone }), 'fort'))), zone);
  }
}
async function ouvrirPdfLocal(f) {
  if (!f) return;
  const moi = ++tour;
  $('ou').textContent = f.name; $('tableaux').replaceChildren(); $('videos').replaceChildren();
  try { await traiterPdf(new Uint8Array(await f.arrayBuffer()), f.name, f.name, moi); } catch (e) { console.error(e); $('etat').textContent = e.name === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe.' : 'Ce fichier n’est pas un PDF lisible.'; }
}

// ---------- Vidéos ----------
const POURQUOI = {
  youtube: 'Télécharge tes vidéos, celles sous licence libre ou celles dont l’auteur t’a donné l’accord. Tu peux aussi garder la source et le moment exact.',
  drm: 'Vidéo protégée (DRM) : seul son lecteur peut la lire. Tu peux garder la source pour la citer.',
  flux: 'Vidéo diffusée en flux : le compagnon peut essayer de la récupérer si tu en as le droit. Tu peux aussi garder la source.',
};
async function montrerVideos() {
  if (enOnglet || !onglet?.id) return;
  const k = `videos-${onglet.id}`;
  const liste = (await chrome.storage.session.get(k))[k] || [];
  const modele = (liste.length || avecVideo) && /^https?:/.test(onglet.url || '') ? await carteModele() : null;
  $('videos').replaceChildren(...(liste.length ? [h('h2', { textContent: pluriel(liste.length, 'vidéo') }), ...liste.map(carteVideo)] : []), ...(modele ? [h('h2', { textContent: 'Modèle pour Claude' }), modele] : []));
}

/** Métadonnées d'une vidéo. YouTube change de vidéo sans recharger la page : on lui demande le bon titre. */
async function sourceVideo(tab) {
  const url = urlVideo(tab.url);
  const src = { ...metaPage, type: 'video', titre: metaPage.titre || titreVideo(tab.title), url, consulte: maintenant() };
  if (/^https:\/\/www\.youtube\.com\/watch/.test(url)) {
    Object.assign(src, { titre: titreVideo(tab.title), auteurs: '', publie: '', site: 'YouTube' });
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(5000) });
      if (r.ok) { const j = await r.json(); src.titre = String(j.title || src.titre); src.auteurs = j.author_name ? `=${String(j.author_name).replace(/;/g, ' ')}` : ''; }
    } catch { /* hors connexion : le titre de l'onglet suffit */ }
  }
  return src;
}

// ---------- Fiche modèle ----------
const trouverModele = async (url) => (await db.elements()).find((e) => e.genre === 'modele' && e.projet === courant && e.provenance.url === url);

/** Exécuté dans la page : repère la vidéo principale et cache la pastille le temps de la capture. */
function reperePage() {
  const v = [...document.querySelectorAll('video')].map((x) => ({ x, r: x.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 100 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth)
    .sort((a, b) => (a.x.paused - b.x.paused) || b.r.width * b.r.height - a.r.width * a.r.height)[0];
  document.querySelectorAll('[data-lola="pastille"]').forEach((p) => { p.style.visibility = 'hidden'; setTimeout(() => { p.style.visibility = ''; }, 700); });
  if (!v) return null;
  return new Promise((ok) => {
    const fin = () => ok({ t: v.x.currentTime, duree: Number.isFinite(v.x.duration) ? v.x.duration : 0, drm: !!v.x.mediaKeys, joue: !v.x.paused, x: v.r.left, y: v.r.top, l: v.r.width, h: v.r.height, vw: v.x.videoWidth, vh: v.x.videoHeight, largeur: innerWidth, hauteur: innerHeight });
    requestAnimationFrame(() => requestAnimationFrame(fin)); setTimeout(fin, 300);
  });
}
async function capturer() {
  const tab = await ongletActif();
  if (!/^https?:/.test(tab?.url || '')) throw new Error('Ouvre d’abord la page de la vidéo.');
  const rs = (await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: reperePage })).filter((r) => r.result)
    .sort((a, b) => (b.result.joue - a.result.joue) || b.result.l * b.result.h - a.result.l * a.result.h);
  if (!rs.length) throw new Error('Aucune vidéo visible à l’écran.');
  const { frameId, result: v } = rs[0];
  if (v.drm) throw new Error('Vidéo protégée (DRM) : la capture n’est pas possible.');
  const vue = await createImageBitmap(await (await fetch(await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }))).blob());
  // Vidéo de la page : on recadre sur l'image, sans les bandes noires du lecteur. Dans un cadre intégré : tout l'onglet.
  let z = { x: 0, y: 0, l: vue.width, h: vue.height };
  if (frameId === 0) {
    const k = vue.width / v.largeur;
    let { x, y, l, h: ht } = v;
    if (v.vw && v.vh) { const e = Math.min(l / v.vw, ht / v.vh); x += (l - v.vw * e) / 2; y += (ht - v.vh * e) / 2; l = v.vw * e; ht = v.vh * e; }
    const x0 = Math.max(0, x); const y0 = Math.max(0, y);
    z = { x: x0 * k + 1, y: y0 * k + 1, l: (Math.min(v.largeur, x + l) - x0) * k - 2, h: (Math.min(v.hauteur, y + ht) - y0) * k - 2 }; // 1 px de marge contre les liserés
  }
  const e = Math.min(1, 1280 / z.l);
  const c = h('canvas', { width: Math.max(1, Math.round(z.l * e)), height: Math.max(1, Math.round(z.h * e)) });
  c.getContext('2d').drawImage(vue, z.x, z.y, z.l, z.h, 0, 0, c.width, c.height);
  vue.close();
  const plan = { id: crypto.randomUUID(), t: v.t, note: '', img: c.toDataURL('image/jpeg', 0.85) };
  const m = await trouverModele(urlVideo(tab.url)) || { id: crypto.randomUUID(), projet: courant, genre: 'modele', cree: new Date().toISOString(), note: '', donnees: null, options: {}, plans: [], provenance: await sourceVideo(tab) };
  m.duree = v.duree || m.duree || 0;
  m.plans.push(plan);
  await db.mettreElement(m);
  await montrerVideos(); await listerBiblio();
  avis(`Plan capturé à ${minutage(v.t)}`);
}
async function planche(e) {
  const plans = plansTries(e.plans);
  const imgs = await Promise.all(plans.map(async (p) => createImageBitmap(await (await fetch(p.img)).blob())));
  const cols = Math.min(plans.length, 3); const L = 460; const M = 16; const T = 52;
  const H = Math.min(820, Math.max(...imgs.map((i) => (i.height / i.width) * L)));
  const c = h('canvas', { width: cols * (L + M) + M, height: Math.ceil(plans.length / cols) * (H + T + M) + M });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  plans.forEach((p, i) => {
    const im = imgs[i]; const k = Math.min(L / im.width, H / im.height);
    const x = M + (i % cols) * (L + M); const y = M + Math.floor(i / cols) * (H + T + M);
    g.drawImage(im, x, y, im.width * k, im.height * k);
    g.fillStyle = '#2b1038'; g.font = '600 17px system-ui,sans-serif'; g.fillText(`${i + 1}. ${minutage(p.t)}`, x, y + im.height * k + 21, L);
    let n = p.note.replace(/\s+/g, ' '); g.font = '15px system-ui,sans-serif';
    if (g.measureText(n).width > L) { while (n && g.measureText(`${n}…`).width > L) n = n.slice(0, -1); n += '…'; }
    g.fillText(n, x, y + im.height * k + 42);
  });
  return new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85))).arrayBuffer());
}
/** Pellicule, notes et export ; utilisé dans la page et dans la bibliothèque. */
function blocModele(e, change = () => {}) {
  const sauver = () => db.mettreElement(e).catch((x) => avis(x.message));
  const zone = h('div');
  const dessiner = () => {
    const plans = plansTries(e.plans);
    zone.replaceChildren(
      h('p', { className: 'meta', textContent: [pluriel(plans.length, 'plan'), texteRythme(plans)].filter(Boolean).join(', ') }),
      h('ol', { className: 'plans' }, plans.map((p) => {
        const vrai = e.plans.find((x) => x.id === p.id);
        return h('li', {}, h('img', { src: p.img, alt: `Plan à ${minutage(p.t)}` }), h('div', {}, h('strong', { textContent: minutage(p.t) }),
          h('input', { value: p.note, placeholder: 'Mouvement, transition, texte, son', 'aria-label': `Note du plan à ${minutage(p.t)}`, onchange: (ev) => { vrai.note = ev.target.value.trim(); sauver(); } }),
          bouton('Retirer', async () => { e.plans = e.plans.filter((x) => x.id !== p.id); await sauver(); dessiner(); change(); }, 'lien')));
      })),
      h('label', { className: 'but' }, 'Ce que je veux créer', h('textarea', { rows: 3, value: e.note, placeholder: 'Sujet, message, public, durée, format 16:9 ou 9:16', onchange: (ev) => { e.note = ev.target.value; sauver(); } })),
      h('div', { className: 'actions' }, plans.length ? [
        bouton('Exporter pour Claude', async () => enregistrerFichier(zipSync(fichiersModele(e, await planche(e))), `modele-${slug(e.provenance.titre, 40)}.zip`, 'application/zip'), 'fort'),
        bouton('Copier le brief', () => copier(brief(e)))] : null));
  };
  dessiner();
  return zone;
}
async function carteModele() {
  const m = await trouverModele(urlVideo(onglet.url));
  return h('article', { className: 'carte' }, h('h3', { textContent: 'Fiche modèle vidéo' }),
    h('p', { className: 'meta', textContent: 'Capture 8 à 15 moments forts de la vidéo, ajoute tes notes, puis exporte le dossier.' }),
    h('div', { className: 'actions' }, bouton('Capturer ce plan', capturer, m?.plans.length ? '' : 'fort')),
    m ? blocModele(m, listerBiblio) : null);
}
function carteVideo(v) {
  const tab = onglet.id;
  const infos = [v.duree ? duree(v.duree) : '', v.largeur ? `${v.largeur} × ${v.hauteur}` : ''].filter(Boolean).join(', ');
  const meta = h('p', { className: 'meta', textContent: infos });
  if (v.statut === 'direct') {
    fetch(v.url, { method: 'HEAD', credentials: 'include' }).then((r) => {
      const o = Number(r.ok && r.headers.get('content-length'));
      if (o) meta.textContent = [infos, `${(o / 1e6).toLocaleString('fr', { maximumFractionDigits: 1 })} Mo`].filter(Boolean).join(', ');
    }).catch(() => {});
  }
  const garder = bouton('Garder la source', async () => {
    const r = await chrome.scripting.executeScript({ target: { tabId: tab, allFrames: true }, func: () => [...document.querySelectorAll('video')].map((x) => x.currentTime).find((t) => t > 0) || 0 }).catch(() => []);
    const t = Math.max(0, ...r.map((x) => x.result || 0));
    await db.mettreElement({ id: crypto.randomUUID(), projet: courant, genre: 'video', cree: new Date().toISOString(), note: t ? `Passage à ${duree(t)}` : '', donnees: null, options: {},
      provenance: await sourceVideo(await chrome.tabs.get(tab)) });
    avis(`Source gardée dans « ${nomProjet()} »`); await listerBiblio();
  }, v.statut === 'direct' || v.lien ? '' : 'fort');
  return h('article', { className: 'carte' }, h('h3', { textContent: v.titre }), meta,
    h('p', { className: 'meta', textContent: POURQUOI[v.statut] || 'Télécharge seulement tes vidéos, tes cours ou des contenus dont la licence le permet.' }),
    h('div', { className: 'actions' }, v.lien ? bouton('Télécharger', async () => { const r = await chrome.runtime.sendMessage({ type: 'telecharger-lien', tab, lien: v.lien }); if (r?.erreur) throw new Error(r.erreur); avis('Préparation du téléchargement…'); }, 'fort') : null, v.statut === 'direct' ? bouton('Télécharger', async () => {
      const r = await chrome.runtime.sendMessage({ type: 'telecharger', tab, url: v.url });
      if (r?.erreur) throw new Error(r.erreur);
      avis('Téléchargement lancé');
    }, 'fort') : null, garder));
}

// ---------- Bibliothèque ----------
const contient = (e, mots) => {
  const t = plat([e.note, codePreuve(e.id), e.texte, e.traduction, ...Object.values(e.lecture || {}), ...(e.relectures || []).flatMap((r) => [r.nom, r.commentaire]), ...(e.plans || []).map((p) => p.note), ...Object.values(e.provenance), ...(e.donnees ? [e.donnees.entetes, ...e.donnees.lignes].map((l) => l.join(' ')) : [])].join(' '));
  return mots.every((m) => t.includes(m));
};
const dernier = (e) => (e.relectures || []).at(-1);
const filtrer = (e) => { const f = $('filtre').value; return !f || (f === 'revoir' ? dernier(e)?.statut === 'revoir' : f === 'nonrelu' ? !dernier(e) : e.genre === f); };
async function listerBiblio() {
  const mots = plat($('cherche').value).split(/\s+/).filter(Boolean);
  const partout = $('partout').checked;
  const liste = (await db.elements()).filter((e) => (partout || e.projet === courant) && contient(e, mots) && filtrer(e));
  const p = projets.find((x) => x.id === courant);
  $('consignes').hidden = !p?.consignes || partout; $('consignes').lastElementChild.textContent = p?.consignes || '';
  $('liste').replaceChildren(h('h2', { textContent: partout ? 'Tous les projets' : nomProjet() }),
    ...(liste.length ? liste.slice(0, 200).map((e) => carteElement(e, partout)) : [h('p', { className: 'vide', textContent: mots.length || $('filtre').value ? 'Rien ne correspond à cette recherche.' : 'Rien ici pour l’instant. Ouvre une page avec un tableau, puis « Garder dans le projet ».' })]),
    ...(liste.length > 200 ? [h('p', { className: 'vide', textContent: `200 éléments affichés sur ${liste.length}. Précise la recherche.` })] : []));
}
function carteElement(e, partout) {
  const p = e.provenance;
  const corps = h('div');
  const resume = [e.genre === 'modele' ? `Modèle vidéo, ${pluriel(e.plans.length, 'plan')}` : e.donnees ? pluriel(e.donnees.lignes.length, 'ligne') : { video: 'Vidéo', lecture: 'Fiche de lecture', passage: 'Passage', page: 'Page hors ligne' }[e.genre], p.site, `consulté le ${p.consulte}`, partout ? projets.find((x) => x.id === e.projet)?.nom : '', dernier(e) ? `${db.STATUTS[dernier(e).statut].toLowerCase()} par ${dernier(e).nom}` : ''].filter(Boolean).join(', ');
  const d = h('details', { ontoggle: () => { if (d.open && !corps.childNodes.length) detail(e, corps); } }, h('summary', { textContent: 'Ouvrir la fiche' }), corps);
  return h('article', { className: 'carte', 'data-id': e.id }, h('h3', { textContent: p.titreTableau || p.titre || 'Sans titre' }), h('p', { className: 'meta', textContent: resume }), d);
}
function blocRelecture(e, sauver) {
  const zone = h('div');
  const dessiner = async () => {
    const nom = h('input', { value: await reglage('monNom', ''), maxLength: 80, onchange: (ev) => chrome.storage.local.set({ monNom: ev.target.value.trim() }) }); const com = h('input', { placeholder: 'Facultatif' });
    const noter = (statut) => async () => { if (!nom.value.trim()) throw new Error('Écris ton nom d’abord.'); (e.relectures ??= []).push({ id: crypto.randomUUID(), nom: nom.value.trim(), statut, commentaire: com.value.trim(), date: new Date().toISOString() }); await sauver(); await dessiner(); avis(db.STATUTS[statut]); };
    zone.replaceChildren(h('ul', { className: 'constats' }, (e.relectures || []).map((r) => h('li', { className: r.statut === 'verifie' ? 'ok' : 'attention' }, h('strong', { textContent: `${db.STATUTS[r.statut]} · ${r.nom}` }), h('p', { textContent: [r.commentaire, r.date ? new Date(r.date).toLocaleDateString('fr') : ''].filter(Boolean).join(' · ') })))),
      etiquette('Ton nom', nom), etiquette('Commentaire', com), h('div', { className: 'actions' }, bouton('Vérifié', noter('verifie'), 'fort'), bouton('À revoir', noter('revoir'))));
  };
  return dessiner().then(() => zone);
}
function corpsElement(e, sauver, marques) {
  if (e.donnees) return [espaceTableau(e, { garde: () => true, sauver, marques }), h('div', { className: 'actions' }, exporteurs(e))];
  if (e.genre === 'modele') return [blocModele(e, montrerVideos)];
  if (e.genre === 'lecture') return champsLecture(e.lecture, sauver);
  if (e.genre === 'passage') return [h('blockquote', { textContent: e.texte }), e.traduction ? h('blockquote', { textContent: e.traduction }) : null, e.traduction ? texteP(`Traduction automatique, ${nomLangue(e.langues[0])} vers ${nomLangue(e.langues[1])}.`) : null];
  if (e.genre === 'page') return [h('div', { className: 'lecture', tabIndex: 0, role: 'region', 'aria-label': 'Texte de la page', textContent: e.texte })];
  return [];
}
function detail(e, corps, marques = []) {
  const p = e.provenance;
  const sauver = () => db.mettreElement(e).catch((x) => avis(x.message));
  const citations = h('div');
  const citer = () => {
        const seg = apaSegments(p);
    citations.replaceChildren(
      h('p', { className: 'cit' }, seg.map((s) => (s.i ? h('i', { textContent: s.t }) : s.t))),
      h('pre', { textContent: bibtex(p) }),
      h('div', { className: 'actions' }, bouton('Copier APA', () => copier(apa(p), seg.map((s) => (s.i ? `<i>${echapper(s.t)}</i>` : echapper(s.t))).join(''))), bouton('Copier BibTeX', () => copier(bibtex(p)))));
  };
  const champ = (cle, libelle, aide = '') => h('label', {}, libelle, h('input', { value: p[cle] || '', placeholder: aide, onchange: (ev) => { p[cle] = ev.target.value.trim(); sauver(); citer(); } }));
  citer();
  corps.replaceChildren(
    ...corpsElement(e, sauver, marques).flat(3).filter(Boolean),
    repli('Preuve', () => blocPreuve(e)), repli(`Relecture${e.relectures?.length ? ` (${e.relectures.length})` : ''}`, () => blocRelecture(e, sauver)),
    h('div', { className: 'fiche' },
      h('dl', {}, [['Code', codePreuve(e.id)], ['Source', p.url ? lien(p.url) : ''], ['Consulté le', p.consulte], ['Page', p.page || ''], ['Empreinte des données d’origine', p.sha256]]
        .filter(([, v]) => v).flatMap(([k, v]) => [h('dt', { textContent: k }), h('dd', {}, v)])),
      citations,
      h('details', {}, h('summary', { textContent: 'Corriger la citation' }), champ('titre', 'Titre'), champ('auteurs', 'Auteurs', 'Nom, Prénom; Nom, Prénom; =Organisation'), champ('publie', 'Date de publication', 'AAAA-MM-JJ'), champ('site', 'Site ou éditeur'), champ('revue', 'Revue'), champ('doi', 'DOI')),
      p.code ? h('details', {}, h('summary', { textContent: 'Code d’extraction' }), h('pre', { textContent: p.code }), bouton('Copier le code', () => copier(p.code))) : null,
      e.genre === 'modele' ? null : h('label', {}, 'Note', h('textarea', { rows: 2, value: e.note, onchange: (ev) => { e.note = ev.target.value; sauver(); } }))),
    h('div', { className: 'actions' }, bouton('Supprimer', async () => {
      if (!await dialogue({ titre: 'Supprimer cet élément ?', texte: 'Il sera retiré de la bibliothèque définitivement.', ok: 'Supprimer' })) return;
      await db.oterElement(e.id); await listerBiblio();
    }, 'danger')));
}
/** Ouvre un élément de la bibliothèque, et montre la cellule citée. */
async function ouvrirElement(id, ref = null) {
  const e = (await db.elements()).find((x) => x.id === id); if (!e) throw new Error('Cet élément n’est plus dans la bibliothèque.');
  if (e.projet !== courant) await choisir(e.projet);
  $('cherche').value = ''; $('filtre').value = ''; $('partout').checked = false; await listerBiblio(); vue('biblio');
  let carte = document.querySelector(`#liste [data-id="${CSS.escape(id)}"]`);
  if (!carte) { carte = carteElement(e, false); $('liste').prepend(carte); }
  const d = carte.querySelector('details'); const marques = ref && ref.ligne !== null && ref.col !== null ? [[ref.ligne, ref.col]] : [];
  detail(e, d.lastElementChild, marques); d.open = true; carte.scrollIntoView({ block: 'start' }); d.querySelector('summary').focus({ preventScroll: true });
  if (marques.length) avis(`Valeur citée : cellule ${celluleRef(ref.ligne, ref.col)}`);
}
async function exporterProjet() {
  const liste = (await db.elements()).filter((e) => e.projet === courant).reverse();
  if (!liste.length) throw new Error('Ce projet est vide.');
  const f = {}; const bib = []; const cles = new Set();
  for (const [i, e] of liste.entries()) {
    const p = e.provenance;
    const nom = `${String(i + 1).padStart(2, '0')}-${slug(p.titreTableau || p.titre, 40)}`;
    if (e.donnees) { const d = preparer(e.donnees, e.options); f[`donnees/${nom}.csv`] = strToU8(versCsv(d)); f[`code/${nom}.py`] = strToU8(versPandas(d, p)); }
    if (e.genre === 'modele' && e.plans.length) for (const [k, v] of Object.entries(fichiersModele(e, await planche(e)))) f[`modeles/${nom}/${k}`] = v;
    const w = await db.temoin(e.id); if (w) f[`temoins/${nom}.html`] = strToU8(temoinSur(w.html));
    f[`fiches/${nom}.json`] = strToU8(JSON.stringify({ code: codePreuve(e.id), ...p, ...(e.lecture ? { lecture: e.lecture } : {}), ...(e.texte ? { texte: e.texte, traduction: e.traduction } : {}), relectures: e.relectures, note: e.note, citationApa: apa(p) }, null, 2));
    const base = cleBibtex(p); let c = base;
    for (let n = 2; cles.has(c); n++) c = `${base}-${n}`;
    cles.add(c); bib.push(bibtex(p, c));
  }
  f['references.bib'] = strToU8(bib.join('\n'));
  f['references.ris'] = strToU8(liste.map((e) => versRis(e.provenance)).join('\r\n'));
  f['bibliographie-apa.txt'] = strToU8([...new Set(liste.map((e) => apa(e.provenance)))].sort((a, b) => a.localeCompare(b, 'fr')).join('\n\n') + '\n');
  enregistrerFichier(zipSync(f), `${slug(nomProjet())}.zip`, 'application/zip');
}

// ---------- Démarrage ----------
function vue(v) {
  for (const x of ['page', 'biblio', 'outils']) { $(`v-${x}`).hidden = x !== v; $(`t-${x}`).setAttribute('aria-selected', String(x === v)); $(`t-${x}`).tabIndex = x === v ? 0 : -1; }
}
const agir = (id, f) => $(id).addEventListener('click', () => Promise.resolve(f()).catch((e) => { console.error(e); avis(e.message); }));
agir('t-page', () => vue('page')); agir('t-biblio', () => vue('biblio')); agir('t-outils', () => vue('outils'));
$('t-page').parentElement.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const t = [...document.querySelectorAll('[role=tab]')]; const n = t[(t.indexOf(document.activeElement) + d + t.length) % t.length]; n.focus(); n.click(); });
agir('plein', () => chrome.tabs.create({ url: chrome.runtime.getURL('panel/panel.html?grand') }));
agir('analyser', analyser);
agir('nouveau', async () => { const nom = await dialogue({ titre: 'Nom du projet', saisie: '', ok: 'Créer' }); if (nom) { const id = crypto.randomUUID(); await db.mettreProjet({ id, nom, cree: new Date().toISOString() }); await choisir(id); } });
agir('renommer', async () => { const p = projets.find((x) => x.id === courant); const nom = await dialogue({ titre: 'Renommer le projet', saisie: p.nom }); if (nom) { await db.mettreProjet({ ...p, nom }); await choisir(p.id); } });
agir('suppr-projet', async () => { if (await dialogue({ titre: `Supprimer « ${nomProjet()} » ?`, texte: 'Le projet et tout son contenu seront effacés définitivement.', ok: 'Supprimer' })) { await db.oterProjet(courant); await choisir(''); } });
agir('zip', exporterProjet);
agir('sauver', async () => enregistrerFichier(JSON.stringify({ format: 'lola', version: 2, projets: await db.projets(), elements: await db.elements(), temoins: await db.temoins(), cartes: await db.cartes(), glossaire: await reglage('glossaire', []) }), `lola-sauvegarde-${jourLocal()}.json`, 'application/json'));
agir('restaurer', () => $('fichier-sauve').click());
$('fichier-sauve').addEventListener('change', async (ev) => {
  const f = ev.target.files[0]; ev.target.value = '';
  if (!f) return;
  try {
    let o; try { o = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier n’est pas une sauvegarde Lola.'); }
    const s = db.validerSauvegarde(o); await db.importer(s); const g = db.validerGlossaire(o.glossaire); if (g.length) { const mien = await reglage('glossaire', []); const ids = new Set(mien.map((x) => x.id)); await chrome.storage.local.set({ glossaire: [...mien, ...g.filter((x) => !ids.has(x.id))] }); } await chargerProjets(); app.version++; await listerBiblio(); avis(`Restauration terminée : ${pluriel(s.elements.length, 'élément')}`);
  } catch (e) { avis(e.message); }
});
$('projet').addEventListener('change', (e) => choisir(e.target.value));
let frappe; $('cherche').addEventListener('input', () => { clearTimeout(frappe); frappe = setTimeout(listerBiblio, 200); });
$('partout').addEventListener('change', listerBiblio); $('filtre').addEventListener('change', listerBiblio);
$('fichier-lola').addEventListener('change', async (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) try { await ouvrirLola(f); } catch (e) { avis(e.message); } });
agir('ouvrir-lola', () => $('fichier-lola').click());
$('temoin').addEventListener('change', (e) => chrome.storage.local.set({ temoin: e.target.checked }));
$('pdf').addEventListener('change', (e) => { ouvrirPdfLocal(e.target.files[0]); e.target.value = ''; });
$('depot').addEventListener('dragover', (e) => { e.preventDefault(); $('depot').classList.add('dessus'); });
$('depot').addEventListener('dragleave', () => $('depot').classList.remove('dessus'));
$('depot').addEventListener('drop', (e) => { e.preventDefault(); $('depot').classList.remove('dessus'); ouvrirPdfLocal(e.dataTransfer.files[0]); });
$('pastille').addEventListener('change', (e) => chrome.storage.local.set({ pastille: e.target.checked }));

Object.assign(app, { courant: () => courant, nomProjet, onglet: async () => (enOnglet ? null : ongletActif()), metaPage: () => metaPage, ouvrirElement, changerProjet: async (id) => { app.version++; await choisir(id); vue('biblio'); }, rafraichir: async () => { app.version++; await listerBiblio(); } });
try { await chargerProjets(); } catch (e) { avis(e.message, true); } finally { document.body.inert = false; } // rien n'est cliquable avant que le projet courant soit connu
montrerOutils($('v-outils')); $('temoin').checked = await reglage('temoin', true);
$('pastille').checked = (await chrome.storage.local.get({ pastille: true })).pastille;
await listerBiblio();
if (enOnglet) { $('plein').hidden = true; $('analyser').hidden = true; $('ou').textContent = 'Ouvre un PDF ci-dessous'; vue('biblio'); $('t-page').textContent = 'Ouvrir un PDF'; } else {
  vue('page');
  chrome.tabs.onActivated.addListener(async (i) => { if (i.windowId === (await chrome.windows.getCurrent()).id) analyser(); });
  chrome.tabs.onUpdated.addListener((id, info) => { if (id === onglet?.id && (info.status === 'complete' || info.url)) analyser(); });
  await analyser();
}
if (location.hash === '#outils') vue('outils');
chrome.runtime.onMessage.addListener((m) => { if (m.type !== 'progres-video') return; if (m.erreur) avis(m.erreur, true); else avis(m.ok ? 'Vidéo enregistrée dans Téléchargements' : { attente: 'En attente : Python est déjà en cours d’installation…', python: 'Installation de Python (une seule fois)…', bibliotheque: 'Installation de la bibliothèque (une seule fois)…' }[m.etape] || `Téléchargement : ${m.pct} %`); });
chrome.storage.onChanged.addListener((c, zone) => {
  if (zone === 'session' && onglet && `videos-${onglet.id}` in c) montrerVideos();
  if (zone === 'local' && c.pastille) $('pastille').checked = c.pastille.newValue !== false;
});

import { statutVideo, nomFichier } from './lib/video.js';
import { texteBrut, comparerTextes } from './lib/changements.js';
import { plat } from './lib/texte.js';
import { lienCompagnon } from './lib/modele.js';

if (chrome.sidePanel) chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
else chrome.action.onClicked.addListener(() => browser.sidebarAction.toggle()); // Firefox

// ---------- Veille ----------
const lireVeilles = async () => (await chrome.storage.local.get({ veilles: [] })).veilles;
async function lireTextePage(url) {
  const r = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`le site répond ${r.status}`);
  if (!/html|text|xml/.test(r.headers.get('content-type') || 'text/html')) throw new Error('ce n’est pas une page de texte');
  return texteBrut((await r.text()).slice(0, 3e6)).slice(0, 2e5);
}
async function ajouterVeille(m) {
  if (!/^https?:/.test(m.url)) throw new Error('Adresse non prise en charge.');
  const texte = await lireTextePage(m.url);
  if (texte.length < 40) throw new Error('Cette page construit son contenu après le chargement : elle ne peut pas être suivie.');
  const v = { id: crypto.randomUUID(), url: m.url, titre: String(m.titre || m.url).slice(0, 200), mot: String(m.mot || '').slice(0, 80), minutes: Math.max(60, Number(m.minutes) || 360), texte, lu: new Date().toISOString() };
  await enSerie(async () => chrome.storage.local.set({ veilles: [v, ...await lireVeilles()] }));
  return { ok: true };
}
async function relireVeilles(tout = false) {
  for (const v of await lireVeilles()) {
    if (!tout && Date.now() - Date.parse(v.lu) < v.minutes * 60000 - 60000) continue;
    const maj = { lu: new Date().toISOString(), erreur: '' };
    try {
      const texte = await lireTextePage(v.url); const d = comparerTextes(v.texte, texte); const mot = plat(v.mot);
      const utile = [...d.ajouts, ...d.retraits].some((l) => !mot || plat(l).includes(mot));
      maj.texte = texte;
      if (utile) {
        maj.changement = { date: maj.lu, vu: false, ajouts: d.ajouts.slice(0, 30).map((l) => l.slice(0, 400)), retraits: d.retraits.slice(0, 30).map((l) => l.slice(0, 400)) };
        chrome.notifications.create(`veille-${v.id}`, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title: 'Une page suivie a changé', message: `${v.titre}\n${(d.ajouts[0] || d.retraits[0]).slice(0, 120)}` }).catch?.(() => {});
      }
    } catch (e) { maj.erreur = `Relecture impossible : ${e.message}`; }
    await enSerie(async () => chrome.storage.local.set({ veilles: (await lireVeilles()).map((x) => (x.id === v.id ? { ...x, ...maj } : x)) }));
  }
  return { ok: true };
}
chrome.alarms.get('veille').then((a) => { if (!a) chrome.alarms.create('veille', { delayInMinutes: 1, periodInMinutes: 30 }); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'veille') relireVeilles().catch(console.error); });
chrome.notifications.onClicked.addListener(async (id) => { const v = (await lireVeilles()).find((x) => id === `veille-${x.id}`); if (v) chrome.tabs.create({ url: v.url }); chrome.notifications.clear(id); });

const cle = (tab) => `videos-${tab}`;
let file = Promise.resolve(); // écritures en série, pour ne perdre aucune vidéo
const enSerie = (f) => { const p = file.then(f); file = p.catch(() => {}); return p; };
const lire = async (tab) => (await chrome.storage.session.get(cle(tab)))[cle(tab)] || [];

const badge = (tab, n) => Promise.all([
  chrome.action.setBadgeBackgroundColor({ tabId: tab, color: '#c23a00' }),
  chrome.action.setBadgeText({ tabId: tab, text: n ? String(n) : '' }),
]).catch(() => {}); // onglet déjà fermé

chrome.tabs.onUpdated.addListener((tab, info) => {
  if (info.url) enSerie(async () => { await chrome.storage.session.remove(cle(tab)); await badge(tab, 0); });
});
chrome.tabs.onRemoved.addListener((tab) => { enSerie(() => chrome.storage.session.remove(cle(tab))); });

async function noter(m, sender) {
  const tab = sender.tab;
  const v = {
    url: String(m.url || '').slice(0, 4000), page: tab.url || sender.url, cadre: sender.url, titre: String(tab.title || 'Vidéo').slice(0, 300),
    duree: Number(m.duree) || 0, largeur: Number(m.largeur) || 0, hauteur: Number(m.hauteur) || 0,
  };
  v.statut = statutVideo({ url: v.url, pages: [v.page, v.cadre], drm: !!m.drm });
  v.lien = lienCompagnon({ statut: v.statut, page: sender.frameId ? sender.url : v.page });
  v.id = v.statut === 'direct' ? v.url : `${v.statut}|${v.cadre}`;
  await enSerie(async () => {
    const liste = [v, ...(await lire(tab.id)).filter((x) => x.id !== v.id)].slice(0, 20);
    await chrome.storage.session.set({ [cle(tab.id)]: liste });
    await badge(tab.id, liste.length);
  });
  const { pastille = true } = await chrome.storage.local.get('pastille');
  return { pastille: pastille && (v.statut === 'direct' || !!v.lien), lien: v.lien };
}

async function telecharger(tab, url) {
  const v = (await lire(tab)).find((x) => x.url === url && x.statut === 'direct');
  if (!v) throw new Error('Cette vidéo ne peut pas être téléchargée.');
  let mime = '';
  try { mime = (await fetch(url, { method: 'HEAD', credentials: 'include', signal: AbortSignal.timeout(5000) })).headers.get('content-type') || ''; } catch { /* facultatif */ }
  await chrome.downloads.download({ url, filename: nomFichier(v.titre, url, mime) });
  return { ok: true };
}

// ---------- Compagnon : téléchargement par le script Python ----------
const COMPAGNON = 'org.gemula.lola';
const enCours = new Map();
async function parCompagnon(tab, lien) {
  if (!(await lire(tab)).some((x) => x.lien && x.lien === lien)) throw new Error('Relance la lecture de la vidéo, puis réessaie.');
  if (enCours.has(lien)) return { ok: true };
  const dire = (m) => { const x = { type: 'progres-video', lien, ...m }; chrome.tabs.sendMessage(tab, x).catch(() => {}); chrome.runtime.sendMessage(x).catch(() => {}); };
  const port = chrome.runtime.connectNative(COMPAGNON); enCours.set(lien, port); let fini = false; let recu = false;
  port.onMessage.addListener((m) => { recu = true; if (m.ok || m.erreur) { fini = true; enCours.delete(lien); } dire({ etape: String(m.etape || ''), pct: Number(m.pct) || 0, ok: !!m.ok, fichier: String(m.fichier || ''), erreur: String(m.erreur || '') }); if (fini) port.disconnect(); });
  port.onDisconnect.addListener((p) => {
    const raison = chrome.runtime.lastError?.message || p?.error?.message || ''; enCours.delete(lien); if (fini) return;
    if (recu) { dire({ erreur: 'Le téléchargement s’est arrêté. Réessaie.' }); return; }
    console.info('Compagnon injoignable', raison); dire({ erreur: 'Installe d’abord le compagnon : la marche à suivre vient de s’ouvrir.' });
    chrome.tabs.create({ url: chrome.runtime.getURL('panel/compagnon.html') });
  });
  port.postMessage({ action: 'telecharger', lien });
  return { ok: true };
}

chrome.runtime.onMessage.addListener((m, sender, repondre) => {
  if (sender.id !== chrome.runtime.id) return false;
  const tab = sender.tab?.id;
  let p;
  if (m.type === 'video-lue' && tab) p = noter(m, sender);
  else if (m.type === 'telecharger') p = telecharger(tab && !sender.url.startsWith(chrome.runtime.getURL('')) ? tab : m.tab, m.url);
  else if (m.type === 'telecharger-lien') p = parCompagnon(tab && !sender.url.startsWith(chrome.runtime.getURL('')) ? tab : m.tab, m.lien);
  else if (m.type === 'sans-pastille') p = chrome.storage.local.set({ pastille: false });
  else if (sender.url?.startsWith(chrome.runtime.getURL('')) && m.type === 'veille-ajouter') p = ajouterVeille(m);
  else if (sender.url?.startsWith(chrome.runtime.getURL('')) && m.type === 'veille-relire') p = relireVeilles(true);
  else return false;
  Promise.resolve(p).then((r) => repondre(r || {}), (e) => repondre({ erreur: e.message }));
  return true;
});

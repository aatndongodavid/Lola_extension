// Outils d'interface partagés. « app » est complété par panel.js au démarrage.
import { jourLocal } from '../src/lib/provenance.js';
export const app = { version: 0, changerProjet: async () => {}, courant: () => '', nomProjet: () => '', onglet: async () => null, metaPage: () => ({}), rafraichir: async () => {}, ouvrirElement: async () => {} };
export const $ = (id) => document.getElementById(id);
export const h = (tag, props = {}, ...enfants) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...enfants.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
};
export const bouton = (t, f, cls = '') => h('button', {
  type: 'button', className: cls, textContent: t,
  onclick: async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await f(b); } catch (e) { console.warn(e); avis(e.message); } finally { b.disabled = false; } },
});
let minuteur;
export function avis(t) { $('avis').textContent = t; $('avis').classList.add('la'); clearTimeout(minuteur); minuteur = setTimeout(() => $('avis').classList.remove('la'), Math.max(3200, t.length * 60)); }
export function dialogue({ titre, texte = '', saisie = null, ok = 'Valider' }) {
  $('dlg-t').textContent = titre; $('dlg-p').textContent = texte; $('dlg-ok').textContent = ok;
  $('dlg-i').hidden = saisie === null; $('dlg-i').required = saisie !== null; $('dlg-i').value = saisie || '';
  $('dlg').returnValue = 'non'; $('dlg').showModal();
  return new Promise((r) => $('dlg').addEventListener('close', () => r($('dlg').returnValue === 'ok' ? (saisie === null ? true : $('dlg-i').value.trim()) : null), { once: true }));
}
export function enregistrerFichier(contenu, nom, type) {
  const u = URL.createObjectURL(new Blob([contenu], { type }));
  h('a', { href: u, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export const copier = async (t, html) => {
  if (html) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([t], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
  else await navigator.clipboard.writeText(t);
  avis('Copié');
};
export const maintenant = () => { const d = new Date(); return `${jourLocal(d)} ${d.toTimeString().slice(0, 5)}`; };
export { pluriel } from '../src/lib/texte.js';
export const texteP = (t, c = 'meta') => h('p', { className: c, textContent: t });
export const etiquette = (t, champ) => h('label', { className: 'ligne' }, t, champ);
export const liste = (options, valeur = '', props = {}) => h('select', props, options.map(([v, t]) => h('option', { value: v, textContent: t, selected: v === valeur })));
export const lien = (url, t = url) => (/^https?:/.test(url) ? h('a', { href: url, target: '_blank', rel: 'noreferrer', textContent: t }) : h('span', { textContent: t }));
/** Bloc repliable, construit à la première ouverture. */
export function repli(titre, construire, cls = 'repli') {
  const corps = h('div'); let fait = -1;
  const d = h('details', { className: cls, ontoggle: () => { if (!d.open || (fait >= 0 && (cls !== 'outil' || fait === app.version))) return; fait = app.version; Promise.resolve(construire(corps)).then((x) => { if (x) corps.replaceChildren(...[x].flat(3).filter(Boolean)); }).catch((e) => { fait = -1; console.warn(e); corps.replaceChildren(texteP(e.message, 'alerte')); }); } }, h('summary', { textContent: titre }), corps);
  return d;
}
let lieux;
export const chargerCartes = () => (lieux ??= Promise.all([fetch('../src/donnees/cartes.json').then((r) => r.json()), import('../src/lib/lieux.js')]).then(([c, m]) => ({ cartes: c.cartes, lieux: m.indexLieux(c) })));
export const reglage = async (k, defaut) => (await chrome.storage.local.get({ [k]: defaut }))[k];

// ---------- Lecture d'une page ----------
const attendreChargement = (id) => new Promise((ok) => {
  const fin = () => { clearTimeout(t); chrome.tabs.onUpdated.removeListener(f); ok(); };
  const f = (i, info) => { if (i === id && info.status === 'complete') fin(); };
  const t = setTimeout(fin, 30000);
  chrome.tabs.onUpdated.addListener(f);
  chrome.tabs.get(id).then((x) => { if (x.status === 'complete' && x.url && x.url !== 'about:blank') fin(); }, fin);
});
/** Ouvre une adresse dans un onglet d'arrière-plan, la lit, puis referme l'onglet. */
export async function lirePage(url, { temoin = false } = {}) {
  if (!/^https?:/.test(url)) throw new Error('Cette source n’a pas d’adresse web.');
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await attendreChargement(tab.id); await new Promise((r) => setTimeout(r, 700));
    const cadres = (await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['/src/extraire-page.js'] })).map((r) => ({ ...r.result, principal: r.frameId === 0 }));
    const page = cadres.find((c) => c.principal);
    if (!page?.url) throw new Error('Page illisible.');
    const w = temoin ? await lireTemoin(tab.id) : null;
    return { ...page, tableaux: cadres.filter((c) => c.tableaux).flatMap((c) => c.tableaux.map((t) => ({ ...t, cadre: c.url }))), temoin: w };
  } finally { await chrome.tabs.remove(tab.id).catch(() => {}); }
}
export const lireTemoin = async (tabId) => (await chrome.scripting.executeScript({ target: { tabId }, files: ['/src/temoin-page.js'] }))[0]?.result || null;
export async function selection() {
  const t = await app.onglet(); if (!t?.id) return '';
  const r = await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, func: () => getSelection().toString().trim() }).catch(() => []);
  return r.map((x) => x.result).find(Boolean) || '';
}

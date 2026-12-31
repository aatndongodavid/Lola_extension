// Stockage local (IndexedDB). Rien ne quitte l'ordinateur.
let base;
const ouvrir = () => (base ??= new Promise((ok, ko) => {
  // Ancien nom de l'extension, gardé pour ne pas perdre les bibliothèques existantes.
  const r = indexedDB.open('sourcier', 2);
  r.onupgradeneeded = (ev) => {
    if (ev.oldVersion < 1) {
      r.result.createObjectStore('projets', { keyPath: 'id' });
      r.result.createObjectStore('elements', { keyPath: 'id' }).createIndex('projet', 'projet');
    }
    // Version 2 : copies témoins (même identifiant que l'élément) et cartes de révision.
    r.result.createObjectStore('temoins', { keyPath: 'id' });
    r.result.createObjectStore('cartes', { keyPath: 'id' }).createIndex('projet', 'projet');
  };
  r.onblocked = () => ko(new Error('Lola est ouverte dans un autre onglet avec une ancienne version. Ferme-le puis réessaie.'));
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); base = undefined; }; ok(r.result); };
  r.onerror = () => ko(r.error);
}));
async function tx(mode, f) {
  const t = (await ouvrir()).transaction(['projets', 'elements', 'temoins', 'cartes'], mode);
  return new Promise((ok, ko) => {
    const req = f(t);
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => ko(t.error || new Error('Écriture impossible'));
  });
}
export const projets = async () => (await tx('readonly', (t) => t.objectStore('projets').getAll())).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
export const elements = async () => (await tx('readonly', (t) => t.objectStore('elements').getAll())).sort((a, b) => b.cree.localeCompare(a.cree));
export const mettreProjet = (p) => tx('readwrite', (t) => { t.objectStore('projets').put(p); });
export const mettreElement = (e) => tx('readwrite', (t) => { e.modifie = new Date().toISOString(); t.objectStore('elements').put(e); });
export const oterElement = (id) => tx('readwrite', (t) => { t.objectStore('elements').delete(id); t.objectStore('temoins').delete(id); });
export const oterProjet = (id) => tx('readwrite', (t) => {
  t.objectStore('projets').delete(id);
  t.objectStore('elements').index('projet').openKeyCursor(id).onsuccess = (ev) => {
    const c = ev.target.result;
    if (c) { t.objectStore('elements').delete(c.primaryKey); t.objectStore('temoins').delete(c.primaryKey); c.continue(); }
  };
  t.objectStore('cartes').index('projet').openKeyCursor(id).onsuccess = (ev) => { const c = ev.target.result; if (c) { t.objectStore('cartes').delete(c.primaryKey); c.continue(); } };
});

export const temoin = (id) => tx('readonly', (t) => t.objectStore('temoins').get(id));
export const temoins = () => tx('readonly', (t) => t.objectStore('temoins').getAll());
export const mettreTemoin = (w) => tx('readwrite', (t) => { t.objectStore('temoins').put(w); });
export const cartes = () => tx('readonly', (t) => t.objectStore('cartes').getAll());
export const mettreCarte = (c) => tx('readwrite', (t) => { t.objectStore('cartes').put(c); });
export const oterCarte = (id) => tx('readwrite', (t) => { t.objectStore('cartes').delete(id); });

export const GENRES = ['tableau', 'video', 'modele', 'lecture', 'passage', 'page'];
export const STATUTS = { verifie: 'Vérifié', revoir: 'À revoir' };
const s = (v) => (v === undefined || v === null ? '' : String(v));
const IMAGE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const liste0 = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : []);
const grille = (d) => ({ entetes: (d?.entetes || []).map(s), lignes: (d?.lignes || []).map((l) => l.map(s)) });

/** Vérifie et normalise une sauvegarde ou un projet partagé avant import : rien d'inconnu ne passe. */
export function validerSauvegarde(o) {
  if (!['lola', 'sourcier'].includes(o?.format) || !Array.isArray(o.projets) || !Array.isArray(o.elements)) throw new Error('Ce fichier n’est pas une sauvegarde Lola.');
  const liste = liste0;
  const ps = liste(o.projets).map((p) => ({ id: s(p.id), nom: s(p.nom) || 'Sans nom', cree: s(p.cree), consignes: s(p.consignes), question: s(p.question) }));
  const ids = new Set(ps.map((p) => p.id));
  const es = liste(o.elements).filter((e) => ids.has(s(e.projet)) && e.provenance).map((e) => {
    const genre = GENRES.includes(e.genre) ? e.genre : 'tableau';
    return {
      id: s(e.id), projet: s(e.projet), genre, cree: s(e.cree), modifie: s(e.modifie || e.cree), note: s(e.note),
      options: { entete: e.options?.entete !== false, nombres: ['auto', 'virgule', 'point', 'texte'].includes(e.options?.nombres) ? e.options.nombres : 'auto' },
      ...(genre === 'modele' ? {
        duree: Number(e.duree) || 0,
        plans: liste(e.plans).filter((p) => IMAGE.test(p.img)).map((p) => ({ id: s(p.id), t: Math.max(0, Number(p.t) || 0), note: s(p.note), img: p.img })),
      } : {}),
      ...(genre === 'lecture' ? { lecture: Object.fromEntries(['objectif', 'methode', 'resultats', 'limites'].map((k) => [k, s(e.lecture?.[k])])) } : {}),
      ...(['passage', 'page'].includes(genre) ? { texte: s(e.texte) } : {}),
      ...(genre === 'passage' && e.traduction ? { traduction: s(e.traduction), langues: [s(e.langues?.[0]), s(e.langues?.[1])] } : {}),
      donnees: genre === 'tableau' ? grille(e.donnees) : null,
      ...(genre === 'tableau' && e.origine ? { origine: grille(e.origine), journal: (Array.isArray(e.journal) ? e.journal : []).map(s) } : {}),
      ...(Array.isArray(e.alias) ? { alias: e.alias.map(s) } : {}),
      relectures: liste(e.relectures).map((r) => ({ id: s(r.id), nom: s(r.nom).slice(0, 80), statut: Object.hasOwn(STATUTS, s(r.statut)) ? s(r.statut) : 'revoir', commentaire: s(r.commentaire), date: s(r.date) })),
      provenance: Object.fromEntries(Object.entries(e.provenance).map(([k, v]) => [k, k === 'page' ? Number(v) || 0 : s(v)])),
    };
  });
  const gardes = new Set(es.map((e) => e.id));
  return {
    projets: ps, elements: es,
    temoins: liste(o.temoins).filter((w) => gardes.has(s(w.id))).map((w) => ({ id: s(w.id), html: s(w.html).slice(0, 6e6), texte: s(w.texte), image: IMAGE.test(w.image) ? w.image : '', date: s(w.date), sha256: s(w.sha256) })),
    cartes: liste(o.cartes).filter((c) => ids.has(s(c.projet))).map((c) => ({ id: s(c.id), projet: s(c.projet), question: s(c.question), reponse: s(c.reponse), source: s(c.source), niveau: Math.min(5, Math.max(1, Math.round(Number(c.niveau)) || 1)), prochaine: s(c.prochaine) })),
  };
}

/** Fusion de deux bibliothèques. Renvoie seulement les éléments nouveaux ou changés. */
export function fusionner(moi, lui) {
  const ici = new Map(moi.elements.map((e) => [e.id, e])); const sortis = new Map();
  const signature = (e) => (e.provenance.sha256 ? [e.projet, e.genre, e.provenance.url, e.provenance.sha256].join('|') : '');
  const parSignature = new Map(moi.elements.filter(signature).map((e) => [signature(e), e]));
  const relectures = (a, b) => [...new Map([...(a.relectures || []), ...(b.relectures || [])].map((r) => [r.id, r])).values()].sort((x, y) => x.date.localeCompare(y.date));
  const bilan = { ajoutes: 0, misAJour: 0, doublons: 0, ecarts: 0 };
  const chiffres = (e) => JSON.stringify([e.donnees, e.origine, e.texte, e.provenance.url]);
  for (const e of lui.elements) {
    const m = ici.get(e.id);
    if (m && chiffres(m) !== chiffres(e)) { // même code de preuve, autre contenu : on garde le sien, la version reçue arrive à part
      const id = `${e.id}~${e.modifie || e.cree}`; if (ici.has(id) || sortis.has(id) || (e.modifie || e.cree) <= (m.modifie || m.cree)) continue;
      sortis.set(id, { ...e, id, alias: [], note: `Version reçue, différente de la tienne.${e.note ? ` ${e.note}` : ''}` }); bilan.ecarts++;
      continue;
    }
    if (m) {
      const gagne = (e.modifie || e.cree) > (m.modifie || m.cree) ? e : m; const r = relectures(m, e);
      if (gagne === m && r.length === (m.relectures || []).length) continue;
      sortis.set(e.id, { ...gagne, relectures: r, ...(m.alias || e.alias ? { alias: [...new Set([...(m.alias || []), ...(e.alias || [])])] } : {}) }); bilan.misAJour++;
      continue;
    }
    const jumeau = signature(e) && parSignature.get(signature(e));
    if (jumeau) { // même extrait gardé par deux personnes : l'autre code de preuve continue de marcher
      const j = sortis.get(jumeau.id) || jumeau;
      sortis.set(j.id, { ...j, alias: [...new Set([...(j.alias || []), e.id, ...(e.alias || [])])], relectures: relectures(j, e) }); bilan.doublons++;
      continue;
    }
    sortis.set(e.id, e); parSignature.set(signature(e), e); bilan.ajoutes++;
  }
  const connus = new Set(moi.projets.map((p) => p.id));
  return { ...bilan, projets: lui.projets.filter((p) => !connus.has(p.id)), elements: [...sortis.values()] };
}
export const importer = ({ projets: ps, elements: es, temoins: ts = [], cartes: cs = [] }) => tx('readwrite', (t) => {
  ps.forEach((p) => t.objectStore('projets').put(p));
  es.forEach((e) => t.objectStore('elements').put(e));
  ts.forEach((w) => t.objectStore('temoins').put(w));
  cs.forEach((c) => t.objectStore('cartes').put(c));
});
export const validerGlossaire = (g) => liste0(g).map((x) => ({ id: s(x.id), terme: s(x.terme).slice(0, 80), traduction: s(x.traduction), definition: s(x.definition), url: /^https?:/.test(s(x.url)) ? s(x.url) : '', titre: s(x.titre) })).filter((x) => x.terme.length > 1);

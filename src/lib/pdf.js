// Détection de tableaux dans la couche texte d'un PDF, par alignement.
export function lignesDepuisItems(items) {
  const bons = items.filter((i) => i.str && i.str.trim() && Math.abs(i.transform[1]) < 0.01)
    .map((i) => ({ t: i.str.trim(), x0: i.transform[4], x1: i.transform[4] + i.width, y: i.transform[5], h: i.height || Math.abs(i.transform[3]) || 10 }))
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const lignes = [];
  for (const it of bons) {
    const l = lignes.at(-1);
    if (l && Math.abs(l.y - it.y) <= Math.max(2, Math.min(l.h, it.h) * 0.4)) { l.items.push(it); l.h = Math.max(l.h, it.h); }
    else lignes.push({ y: it.y, h: it.h, items: [it] });
  }
  for (const l of lignes) {
    l.items.sort((a, b) => a.x0 - b.x0);
    l.cel = [];
    for (const it of l.items) {
      const c = l.cel.at(-1);
      const trou = c ? it.x0 - c.x1 : 0;
      if (c && trou < l.h * 0.8) { c.t += (trou > l.h * 0.12 ? ' ' : '') + it.t; c.x1 = Math.max(c.x1, it.x1); }
      else l.cel.push({ t: it.t, x0: it.x0, x1: it.x1 });
    }
  }
  return lignes;
}

export function tableauxDepuisItems(items) {
  const lignes = lignesDepuisItems(items);
  const regions = [];
  let r = [];
  const clore = () => { while (r.length && r.at(-1).cel.length < 2) r.pop(); if (r.filter((l) => l.cel.length > 1).length >= 3) regions.push(r); r = []; };
  lignes.forEach((l, i) => {
    const prec = r.at(-1);
    if (prec && prec.y - l.y > Math.max(prec.h, l.h) * 3.5) clore();
    if (l.cel.length > 1) r.push(l);
    else if (r.length && r.at(-1).cel.length > 1 && lignes[i + 1]?.cel.length > 1) r.push(l); // sous-titre isolé
    else clore();
  });
  clore();
  return regions.map(assembler).filter(Boolean);
}

function assembler(region) {
  const compte = {};
  for (const l of region) compte[l.cel.length] = (compte[l.cel.length] || 0) + 1;
  const seuil = Math.max(2, region.length * 0.25);
  const n = Math.max(...Object.keys(compte).map(Number).filter((k) => k > 1 && compte[k] >= seuil), 0);
  if (!n) return null;
  const modeles = region.filter((l) => l.cel.length === n);
  const cols = Array.from({ length: n }, (_, c) => ({ x0: Math.min(...modeles.map((l) => l.cel[c].x0)), x1: Math.max(...modeles.map((l) => l.cel[c].x1)) }));
  const grille = region.map((l) => {
    const out = Array(n).fill('');
    l.cel.forEach((cel, i) => {
      let k = i;
      if (l.cel.length !== n) {
        let mieux = -Infinity;
        cols.forEach((c, j) => { const s = Math.min(c.x1, cel.x1) - Math.max(c.x0, cel.x0); if (s > mieux) { mieux = s; k = j; } });
      }
      out[k] = out[k] ? `${out[k]} ${cel.t}` : cel.t;
    });
    return out;
  });
  // Texte courant sur deux ou trois colonnes : ce n'est pas un tableau.
  const cellules = grille.flat().filter(Boolean);
  if (n <= 3 && cellules.reduce((s, c) => s + c.length, 0) / cellules.length > 35) return null;
  return { entetes: grille[0], lignes: grille.slice(1) };
}

export async function extrairePdf(octets, { racine, progres = () => {}, maxPages = 200 } = {}) {
  const pdfjs = await import('../../vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = `${racine}vendor/pdf.worker.min.mjs`;
  const tache = pdfjs.getDocument({ data: octets });
  const doc = await tache.promise;
  try {
    const { info } = await doc.getMetadata().catch(() => ({ info: {} }));
    const tableaux = [];
    let car = 0; let texte = '';
    const n = Math.min(doc.numPages, maxPages);
    for (let i = 1; i <= n; i++) {
      progres(i, n);
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      car += items.reduce((s, x) => s + (x.str?.trim().length || 0), 0);
      if (texte.length < 200000) texte += `${items.map((x) => x.str + (x.hasEOL ? '\n' : '')).join('')}\n`;
      tableauxDepuisItems(items).forEach((t) => tableaux.push({ ...t, page: i }));
      page.cleanup();
    }
    const d = /^D:(\d{4})(\d{2})?(\d{2})?/.exec(info?.CreationDate || '');
    return { tableaux, pages: doc.numPages, lues: n, texte, scanne: car === 0, meta: { titre: info?.Title || '', auteurs: info?.Author || '', publie: d ? d.slice(1).filter(Boolean).join('-') : '' } };
  } finally { await tache.destroy(); }
}

/** PDF scanné : chaque page est dessinée puis lue par l'OCR. */
export async function extrairePdfScanne(octets, { racine, lecteur, preparerImage, progres = () => {}, maxPages = 20 }) {
  const pdfjs = await import('../../vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = `${racine}vendor/pdf.worker.min.mjs`;
  const { itemsDepuisMots } = await import('./ocr.js');
  const tache = pdfjs.getDocument({ data: octets }); const doc = await tache.promise;
  try {
    const n = Math.min(doc.numPages, maxPages); const tableaux = []; let texte = ''; let confiance = 0;
    for (let i = 1; i <= n; i++) {
      progres(i, n);
      const page = await doc.getPage(i); const v = page.getViewport({ scale: 2200 / page.getViewport({ scale: 1 }).width });
      const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
      await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise;
      const im = preparerImage(c, c.width, c.height); const r = await lecteur.lire(im); texte += `${r.texte}\n`; confiance += r.confiance / n;
      tableauxDepuisItems(itemsDepuisMots(r.mots, im.height)).forEach((t) => tableaux.push({ ...t, page: i })); page.cleanup();
    }
    return { tableaux, texte, confiance, pages: doc.numPages, lues: n };
  } finally { await tache.destroy(); }
}

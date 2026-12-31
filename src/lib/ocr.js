// Lecture d'images par Tesseract, entièrement sur l'ordinateur.
/** Mots reconnus vers le format des textes de PDF, pour réutiliser la même détection de tableaux. */
export const itemsDepuisMots = (mots, hauteur) => mots.filter((m) => m.text?.trim() && (m.confidence ?? 100) > 25)
  .map((m) => { const h = m.bbox.y1 - m.bbox.y0; return { str: m.text.trim(), transform: [h, 0, 0, h, m.bbox.x0, hauteur - (m.bbox.y0 + m.bbox.y1) / 2], width: m.bbox.x1 - m.bbox.x0, height: h }; });

/** Mots sûrs de la première lecture, complétés par ceux de la seconde là où il n'y avait rien. */
export function unirMots(a, b, seuil = 40) {
  const r = a.filter((m) => m.confidence >= seuil && m.text.trim()); const aire = (x) => (x.x1 - x.x0) * (x.y1 - x.y0);
  const couvre = (x, y) => Math.max(0, Math.min(x.x1, y.x1) - Math.max(x.x0, y.x0)) * Math.max(0, Math.min(x.y1, y.y1) - Math.max(x.y0, y.y0)) > 0.2 * Math.min(aire(x), aire(y));
  for (const m of b) if (m.confidence >= seuil && m.text.trim() && !r.some((x) => couvre(x.bbox, m.bbox))) r.push(m);
  return r;
}
export async function lecteurOcr(racine, langues = ['fra'], progres = () => {}) {
  const { createWorker } = (await import('../../vendor/tesseract/tesseract.esm.min.js')).default;
  const base = `${racine}vendor/tesseract/`;
  const w = await createWorker(langues, 1, { workerPath: `${base}worker.min.js`, workerBlobURL: false, corePath: `${base}tesseract-core-simd-lstm.wasm.js`, langPath: base.slice(0, -1), cacheMethod: 'none', gzip: true, logger: (m) => { if (m.status === 'recognizing text') progres(m.progress); } });
  await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
  return {
    // Deux lectures : en bloc, puis en texte épars. La seconde rattrape les cellules isolées que la première oublie.
    lire: async (image) => {
      const passe = async (mode) => { await w.setParameters({ tessedit_pageseg_mode: mode }); const { data } = await w.recognize(image, {}, { blocks: true, text: true }); return { data, mots: (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))) }; };
      const bloc = await passe('6'); const epars = await passe('11');
      return { texte: bloc.data.text, confiance: bloc.data.confidence, mots: unirMots(bloc.mots, epars.mots) };
    },
    fermer: () => w.terminate(),
  };
}
/** Noir et blanc de l'image. Le noir est plafonné : une page presque vide ne doit pas virer au noir. */
export function bornesContraste(histo, n) {
  let a = 0; let s = 0; while (a < 120 && (s += histo[a]) < n * 0.005) a++;
  let b = 255; s = 0; while (b > a + 60 && (s += histo[b]) < n * 0.05) b--;
  return [a, b];
}
/** Agrandit les petites images, passe en gris et étire le contraste. */
export function preparerImage(source, l, h) {
  const e = Math.min(4, Math.max(1, 2200 / Math.max(l, 1)), Math.sqrt(16e6 / (l * h))); const c = document.createElement('canvas'); c.width = Math.round(l * e); c.height = Math.round(h * e);
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(source, 0, 0, c.width, c.height);
  const im = g.getImageData(0, 0, c.width, c.height); const p = im.data; const histo = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) { const v = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8; p[i] = v; histo[v]++; }
  const [a, b] = bornesContraste(histo, p.length / 4);
  const k = 255 / Math.max(30, b - a); for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, (p[i] - a) * k));
  g.putImageData(im, 0, 0); return c;
}

// Traduction par le moteur intégré au navigateur (Translator API) : le texte reste sur l'appareil.
export const LANGUES = [['fr', 'français'], ['en', 'anglais'], ['es', 'espagnol'], ['de', 'allemand'], ['ar', 'arabe'], ['pt', 'portugais'], ['it', 'italien'], ['nl', 'néerlandais'],
  ['zh', 'chinois'], ['ja', 'japonais'], ['ko', 'coréen'], ['ru', 'russe'], ['tr', 'turc'], ['hi', 'hindi']];
export const nomLangue = (c) => LANGUES.find(([x]) => x === c)?.[1] || c;

/** Un nombre, un code, une unité seule ou une adresse ne se traduisent pas. */
export const aTraduire = (s) => /\p{L}{2,}/u.test(s || '') && !/^(https?:|www\.|\S+@\S+$)/i.test(s.trim()) && !/^[\d\s.,%+-]+\p{L}{0,3}$/u.test(s.trim());

export async function traduireTableau(t, traduire, progres = () => {}) {
  const textes = [...new Set([t.entetes, ...t.lignes].flat().filter(aTraduire))];
  const table = new Map();
  for (const [i, s] of textes.entries()) { progres(i, textes.length); table.set(s, await traduire(s)); }
  const tr = (s) => table.get(s) ?? s;
  return { entetes: t.entetes.map(tr), lignes: t.lignes.map((l) => l.map(tr)) };
}

export const disponible = () => 'Translator' in globalThis;
/** Langue la plus probable d'un texte, ou '' si le navigateur ne sait pas la reconnaître. */
export async function detecter(texte) {
  if (!('LanguageDetector' in globalThis)) return '';
  try {
    const d = await LanguageDetector.create();
    const [r] = await d.detect(texte.slice(0, 2000)); d.destroy?.();
    const c = r?.detectedLanguage?.split('-')[0];
    return LANGUES.some(([x]) => x === c) ? c : '';
  } catch { return ''; }
}
export async function traducteur(de, vers, progres = () => {}) {
  if (!disponible()) throw new Error('Ce navigateur n’a pas de traducteur intégré. Il faut une version récente d’Edge ou de Chrome sur ordinateur.');
  if (de === vers) throw new Error('Le texte est déjà dans cette langue.');
  const paire = { sourceLanguage: de, targetLanguage: vers };
  if (await Translator.availability(paire) === 'unavailable') throw new Error(`Traduction ${nomLangue(de)} vers ${nomLangue(vers)} indisponible sur cet ordinateur.`);
  const t = await Translator.create({ ...paire, monitor: (m) => m.addEventListener('downloadprogress', (e) => progres(e.loaded)) });
  return { traduire: (s) => t.translate(s), fermer: () => t.destroy?.() };
}

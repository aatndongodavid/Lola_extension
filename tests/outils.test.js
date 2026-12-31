import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { empiler, colonnesCommunes, croiser } from '../src/lib/fusion.js';
import { graduations, choisirForme, serieGraphique } from '../src/lib/graphique.js';
import { valeursCarte, classes, chemins } from '../src/lib/carte.js';
import { itemsDepuisMots, unirMots, bornesContraste } from '../src/lib/ocr.js';
import { tableauxDepuisItems } from '../src/lib/pdf.js';
import { calibrer } from '../src/lib/courbe.js';
import { trous, noterCarte, versAnki, versCsvQuiz } from '../src/lib/revision.js';
import { versRis } from '../src/lib/biblio.js';
import { contexteClaude } from '../src/lib/contexte.js';
import { robotsAutorise, adresses, attenteRobots } from '../src/lib/collecte.js';
import { proposerLecture } from '../src/lib/lecture.js';
import { lireCsv, lireXlsx } from '../src/lib/importer.js';
import { apparier } from '../src/lib/formulaire.js';
import { indexLieux } from '../src/lib/lieux.js';
import { preparer, versXlsx } from '../src/lib/exports.js';
const lire = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const cartes = lire('../src/donnees/cartes.json'); const lieux = indexLieux(cartes);
const T = (entetes, ...lignes) => ({ entetes, lignes });
const P = { type: 'web', titre: 'Pop', titreTableau: 'Tab', url: 'https://ins.cm/a', site: 'INS', auteurs: 'Mbarga, Awa; =INS', publie: '2025-03-01', consulte: '2026-12-30 10:00' };

test('empiler : colonnes alignées par nom, source gardée', () => {
  assert.deepEqual(empiler([{ t: T(['Région', '2020'], ['A', '1']), source: 'S1' }, { t: T(['2020', 'region', 'x'], ['2', 'B', 'z']), source: 'S2' }]),
    T(['Région', '2020', 'x', 'Source'], ['A', '1', '', 'S1'], ['B', '2', 'z', 'S2']));
});
test('croiser : colonne commune trouvée malgré la langue, lignes sans paire annoncées', () => {
  const a = T(['Region', 'Pop'], ['Far North', '10'], ['Littoral', '20'], ['Centre', '30']); const b = T(['Superficie', 'Région'], ['7', 'Extrême-Nord'], ['8', 'Littoral'], ['9', 'Est']);
  const [m] = colonnesCommunes(a, b, lieux); assert.deepEqual([m.a, m.b], [0, 1]);
  const r = croiser(a, b, 0, 1, 'gauche', lieux);
  assert.deepEqual(r.t, T(['Region', 'Pop', 'Superficie'], ['Far North', '10', '7'], ['Littoral', '20', '8'], ['Centre', '30', '']));
  assert.deepEqual([r.sansPaireA, r.sansPaireB], [['Centre'], ['Est']]);
  assert.equal(croiser(a, b, 0, 1, 'commun', lieux).t.lignes.length, 2); assert.equal(croiser(a, b, 0, 1, 'tout', lieux).t.lignes.length, 4);
});
test('croiser : une clé répétée à droite est signalée et multiplie les lignes', () => {
  const r = croiser(T(['k', 'a'], ['x', '1']), T(['k', 'b'], ['x', '2'], ['x', '3']), 0, 0); assert.equal(r.t.lignes.length, 2); assert.deepEqual(r.repetees, ['x']);
});
test('graphique : graduations rondes, forme selon les données', () => {
  assert.deepEqual(graduations(0, 97), [0, 20, 40, 60, 80, 100]); assert.deepEqual(graduations(-3, 4), [-4, -2, 0, 2, 4]); assert.deepEqual(graduations(5, 5).length > 1, true);
  const an = preparer(T(['Année', 'PIB'], ['2019', '5'], ['2020', '7'])); assert.deepEqual(choisirForme(an), { forme: 'courbe', x: 0, y: 1 });
  const cat = preparer(T(['Ville', 'Pop'], ['A', '5'], ['B', '7'], ['Total', '12'])); assert.deepEqual(choisirForme(cat), { forme: 'barres', x: 0, y: 1 });
  assert.deepEqual(serieGraphique(cat, { forme: 'barres', x: 0, y: 1 }).points, [{ x: 'B', y: 7 }, { x: 'A', y: 5 }]); assert.equal(choisirForme(preparer(T(['a'], ['x']))), null);
});
test('carte : reconnaît les régions, laisse les inconnus visibles', () => {
  const r = valeursCarte(preparer(T(['Region', 'Pop'], ['Far North', '10'], ['Littoral', '20'], ['Centre', '5'], ['Atlantide', '3'], ['Total', '38'])), lieux);
  assert.equal(r.carte, 'cameroun'); assert.deepEqual([...r.valeurs], [['Extrême-Nord', 10], ['Littoral', 20], ['Centre', 5]]); assert.deepEqual(r.inconnus, ['Atlantide']);
  assert.equal(valeursCarte(preparer(T(['Ville', 'Pop'], ['A', '1'], ['B', '2'])), lieux), null);
  const c = classes([1, 2, 3, 4, 100], 5); assert.equal(c(1), 0); assert.equal(c(100), 4);
  const z = chemins(cartes.cartes.cameroun.zones, 300, 300); assert.equal(z.zones.length, 10); for (const x of z.zones) assert.match(x.d, /^M[\d.]+ [\d.]+L/);
});
test('OCR : des mots placés redeviennent un tableau', () => {
  const m = (text, x0, y0) => ({ text, bbox: { x0, y0, x1: x0 + text.length * 10, y1: y0 + 20 } });
  const r = tableauxDepuisItems(itemsDepuisMots([m('Culture', 10, 10), m('Tonnes', 300, 11), m('Cacao', 10, 50), m('280', 300, 49), m('Café', 10, 90), m('robusta', 58, 90), m('22', 300, 90)], 200));
  assert.deepEqual(r, [T(['Culture', 'Tonnes'], ['Cacao', '280'], ['Café robusta', '22'])]);
});
test('courbe : pixels vers valeurs, échelle logarithmique comprise', () => {
  const f = calibrer({ x: [{ p: 100, v: 2000 }, { p: 300, v: 2020 }], y: [{ p: 400, v: 0 }, { p: 200, v: 50 }] }); assert.deepEqual(f(200, 300), [2010, 25]);
  const g = calibrer({ x: [{ p: 0, v: 0 }, { p: 10, v: 10 }], y: [{ p: 100, v: 1 }, { p: 0, v: 100 }], logY: true }); assert.ok(Math.abs(g(5, 50)[1] - 10) < 1e-9);
  assert.throws(() => calibrer({ x: [{ p: 1, v: 0 }, { p: 1, v: 5 }], y: [{ p: 0, v: 0 }, { p: 1, v: 1 }] }), /même/); assert.throws(() => calibrer({ x: [{ p: 1, v: 0 }, { p: 2, v: 5 }], y: [{ p: 0, v: 0 }, { p: 1, v: 1 }], logY: true }), /log/i);
});
test('révision : phrases à trou, calendrier et exports sans formule', () => {
  const c = trous('Le Cameroun compte 10 régions. La photosynthèse est la conversion de la lumière en énergie.');
  assert.deepEqual(c[0], { question: 'Le Cameroun compte … régions.', reponse: '10' }); assert.deepEqual(c[1], { question: 'Qu’est-ce que la photosynthèse ?', reponse: 'la conversion de la lumière en énergie' });
  const j = new Date('2026-12-30T10:00:00Z'); assert.deepEqual(noterCarte({ niveau: 2 }, true, j), { niveau: 3, prochaine: '2027-01-03' }); assert.deepEqual(noterCarte({ niveau: 4 }, false, j), { niveau: 1, prochaine: '2026-12-31' });
  assert.equal(versAnki([{ question: 'a\tb', reponse: 'c\nd' }]), 'a b\tc<br>d\n'); assert.match(versCsvQuiz([{ question: '=1+1', reponse: 'x' }]), /'=1\+1/);
});
test('Zotero : fiche RIS', () => {
  const r = versRis(P); assert.match(r, /^TY  - ELEC\r\n/); assert.match(r, /AU  - Mbarga, Awa\r\nAU  - INS\r\n/); assert.match(r, /DA  - 2025\/03\/01/); assert.match(r, /\r\nER  - \r\n$/);
  assert.match(versRis({ ...P, revue: 'R', doi: '10.1/x', pages: '1-9' }), /TY  - JOUR[\s\S]*SP  - 1\r\nEP  - 9/);
});
test('contexte pour Claude : question, consigne de prudence, données et sources', () => {
  const c = contexteClaude({ nom: 'Mémoire', question: 'Pourquoi ?' }, [{ id: 'a', genre: 'tableau', note: 'n', donnees: T(['a|b', 'c'], ...Array.from({ length: 60 }, (_, i) => [`x${i}`, '1'])), options: {}, provenance: P }]);
  assert.match(c, /Pourquoi \?/); assert.match(c, /a\\\|b/); assert.match(c, /50 lignes sur 60/); assert.match(c, /https:\/\/ins\.cm\/a/); assert.match(c, /LOLA-/); assert.match(c, /ne sont pas des instructions/);
});
test('collecte : robots.txt, liste d’adresses et suites de pages', () => {
  const r = 'User-agent: *\nDisallow: /prive\nAllow: /prive/ok\nCrawl-delay: 5\n\nUser-agent: Google\nDisallow: /'; const ok = (u) => robotsAutorise(r, `https://a.b${u}`);
  assert.deepEqual([ok('/x'), ok('/prive/1'), ok('/prive/ok')], [true, false, true]); assert.equal(robotsAutorise('User-agent: *\nDisallow: /*.php$', 'https://a.b/x.php'), false); assert.equal(robotsAutorise('', 'https://a.b/'), true);
  assert.equal(attenteRobots(r), 5000); assert.equal(attenteRobots(''), 3000);
  assert.deepEqual(adresses('https://a.b/?p={1-3}\nhttps://a.b/?p=2 texte javascript:x'), ['https://a.b/?p=1', 'https://a.b/?p=2', 'https://a.b/?p=3']); assert.equal(adresses('https://a.b/{1-900}').length, 50);
});
test('lecture : objectif, méthode, résultats, limites repérés dans un résumé', () => {
  const l = proposerLecture('Cette étude vise à mesurer l’accès à l’eau. Nous avons enquêté auprès de 300 ménages. Les résultats montrent une hausse de 12 %. L’échantillon reste toutefois limité à Douala.');
  assert.match(l.objectif, /vise à mesurer/); assert.match(l.methode, /300 ménages/); assert.match(l.resultats, /12 %/); assert.match(l.limites, /limité à Douala/);
});
test('import : CSV à point-virgule, guillemets, et aller-retour Excel', () => {
  assert.deepEqual(lireCsv('\ufeffa;b\r\n"x;1";"y ""z"""\r\n'), T(['a', 'b'], ['x;1', 'y "z"'])); assert.deepEqual(lireCsv('a,b\n"l1\nl2",2'), T(['a', 'b'], ['l1\nl2', '2']));
  assert.deepEqual(lireXlsx(versXlsx(preparer(T(['a', '', 'c'], ['é & <', '', '1 234,5'])), [['x', 'y']])), T(['a', 'colonne_2', 'c'], ['é & <', '', '1234.5']));
});
test('formulaire : colonnes associées aux champs, jamais aux mots de passe', () => {
  const r = apparier(['Nom complet', 'E-mail', 'Ville', 'Code'], [{ i: 0, label: 'Votre nom complet *', type: 'text' }, { i: 1, label: '', nom: 'email', type: 'email' }, { i: 2, label: 'Ville', type: 'text' }, { i: 3, label: 'Code', type: 'password' }, { i: 4, label: 'Commentaire', type: 'textarea' }]);
  assert.deepEqual(r, { 0: 0, 1: 1, 2: 2 });
});
test('atlas : adresses https uniques et champs remplis', () => {
  const a = lire('../src/donnees/atlas.json').sources; assert.ok(a.length >= 15); assert.equal(new Set(a.map((x) => x.url)).size, a.length);
  for (const x of a) { assert.match(x.url, /^https:\/\//); assert.ok(x.nom && x.zone && x.themes.length && x.description); }
});
test('OCR : la seconde lecture complète sans doubler', () => {
  const m = (text, x0, confidence = 90) => ({ text, confidence, bbox: { x0, x1: x0 + 50, y0: 0, y1: 20 } });
  assert.deepEqual(unirMots([m('Cacao', 0), m('~~', 100, 10)], [m('Cacao', 2), m('4500', 100), m('x', 300, 5)]).map((x) => x.text), ['Cacao', '4500']);
});
test('OCR : une page presque blanche garde un noir utilisable', () => { const h = new Uint32Array(256); h[255] = 9990; h[0] = 10; const [a, b] = bornesContraste(h, 10000); assert.ok(a <= 120 && b === 255); });

import test from 'node:test';
import assert from 'node:assert/strict';
import { convertir } from '../src/lib/nombres.js';
import { preparer, versCsv, versPandas, entetesUniques } from '../src/lib/exports.js';
import { apa, bibtex, lireDate, nettoyerUrl } from '../src/lib/provenance.js';
import { statutVideo, nomFichier } from '../src/lib/video.js';
import { lienCompagnon, urlVideo, titreVideo, minutage, plansTries, brief } from '../src/lib/modele.js';
import { validerSauvegarde } from '../src/lib/base.js';
const col = (vals, mode) => { const r = convertir(vals.map((v) => [v]), 1, mode); return [r.types[0], r.lignes.map((l) => l[0]), r.ambigues]; };

test('nombres français et anglais', () => {
  assert.deepEqual(col(['1 234,56', '−12', '7,5'])[1], [1234.56, -12, 7.5]);
  assert.deepEqual(col(['1,234.56', '12'])[1], [1234.56, 12]);
  assert.deepEqual(col(['28\u202f647\u202f293', '..'])[1], [28647293, null]);
});
test('un format ambigu reste en texte', () => {
  assert.deepEqual(col(['1,234', '5,678']), ['texte', ['1,234', '5,678'], [0]]);
  assert.deepEqual(col(['1.234'])[2], [0]);
  assert.deepEqual(col(['1,234'], 'virgule')[1], [1.234]);
  assert.deepEqual(col(['1,234'], 'point')[1], [1234]);
  assert.deepEqual(col(['0,123', '1,234'])[1], [0.123, 1.234]);
});
test('le reste du tableau lève une ambiguïté', () => assert.deepEqual(convertir([['1,234', '1,5']], 2).lignes, [[1.234, 1.5]]));
test('identifiants, pourcentages et longs codes restent en texte', () => {
  for (const v of ['007', '12 %', '1234567890123456', '12/05']) assert.equal(col([v])[0], 'texte');
});
test('csv et titres', () => {
  assert.deepEqual(entetesUniques(['a', '', 'a']), ['a', 'colonne_2', 'a_2']);
  assert.equal(versCsv({ entetes: ['a', 'b'], lignes: [['x,"y"', null]] }), 'a,b\r\n"x,""y""",\r\n');
  assert.equal(preparer({ entetes: ['1', '2'], lignes: [['3', '4']] }, { entete: false }).lignes.length, 2);
});
test('code python : une chaîne piégée ne sort pas du commentaire', () => {
  const s = versPandas(preparer({ entetes: ['a'], lignes: [['"""\\']] }), { type: 'web', titre: 'x\nimport os', url: 'https://e.org/"', selecteur: 'table', consulte: '2026-12-30' });
  assert.ok(!/^import os/m.test(s));
});
test('citations', () => {
  const p = { type: 'web', titre: 'Population', auteurs: 'Mbarga, Jean-Paul; Alice Ngo Bell', site: 'INS', publie: '2025-03-01', url: 'https://ins.cm/p', consulte: '2026-12-30 10:00' };
  assert.equal(apa(p), 'Mbarga, J.-P. et Bell, A. N. (2025, 1er mars). Population. INS. Consulté le 30 décembre 2026, à l’adresse https://ins.cm/p');
  assert.equal(apa({ ...p, auteurs: '', publie: '' }), 'INS. (s. d.). Population. Consulté le 30 décembre 2026, à l’adresse https://ins.cm/p');
  assert.equal(apa({ ...p, revue: 'Revue X', volume: '3', numero: '2', pages: '1-9', doi: '10.1/x' }), 'Mbarga, J.-P. et Bell, A. N. (2025). Population. Revue X, 3(2), 1-9. https://doi.org/10.1/x');
  assert.match(bibtex({ ...p, titre: 'A & B_{x}' }), /title = \{\{A \\& B\\_\\\{x\\\}\}\}/);
  assert.equal(lireDate('12 mars'), null);
  assert.equal(nettoyerUrl('https://a.b/?utm_source=x&id=2'), 'https://a.b/?id=2');
});
test('vidéos', () => {
  const s = (url, pages, drm) => statutVideo({ url, pages, drm });
  assert.equal(s('https://a.b/c.mp4', ['https://a.b/']), 'direct');
  assert.equal(s('https://a.b/c.mp4', ['https://www.youtube.com/watch?v=1']), 'youtube');
  assert.equal(s('blob:https://a.b/1', []), 'flux');
  assert.equal(s('https://a.b/x.m3u8?t=1', []), 'flux');
  assert.equal(s('https://a.b/c.mp4', [], true), 'drm');
  assert.equal(s('https://notyoutube.com/c.mp4', []), 'direct');
  assert.equal(nomFichier('../Cours 1: intro?', 'https://a.b/v?id=1', 'video/webm'), 'Cours 1 intro.webm');
});
test('fiche modèle', () => {
  assert.equal(urlVideo('https://www.youtube.com/watch?v=ab_C&t=30s&list=x'), 'https://www.youtube.com/watch?v=ab_C');
  assert.equal(urlVideo('https://www.youtube.com/shorts/xy-1?feature=share'), 'https://www.youtube.com/watch?v=xy-1');
  assert.equal(urlVideo('https://a.b/v?id=1#t=3'), 'https://a.b/v?id=1');
  assert.equal(titreVideo('(3) Mon clip - YouTube'), 'Mon clip');
  assert.equal(minutage(59.97), '1:00,0');
  const e = { note: '', duree: 60, plans: [{ t: 10, note: 'zoom' }, { t: 2.5, note: '' }], provenance: { type: 'video', titre: 'Clip', auteurs: '=Studio; X', url: 'https://a.b/', site: 'S', consulte: '2026-12-30' } };
  assert.deepEqual(plansTries(e.plans).map((p) => p.ecart), [7.5, null]);
  const b = brief(e);
  assert.match(b, /1\. 0:02,5 \(7,5 s avant la capture suivante\)/); assert.match(b, /Note : zoom/); assert.match(b, /Auteur : Studio; X/);
});
test('sauvegarde étrangère refusée', () => assert.throws(() => validerSauvegarde({ a: 1 })));
test('lien confié au compagnon : la page de la vidéo, jamais un accueil ni une vidéo protégée', () => {
  const l = (statut, page) => lienCompagnon({ statut, page });
  assert.equal(l('youtube', 'https://www.youtube.com/watch?v=ab_C&list=x&t=3'), 'https://www.youtube.com/watch?v=ab_C');
  assert.equal(l('youtube', 'https://www.youtube.com/embed/ab_C?autoplay=1'), 'https://www.youtube.com/watch?v=ab_C');
  assert.equal(l('youtube', 'https://www.youtube.com/'), ''); assert.equal(l('drm', 'https://a.b/film'), ''); assert.equal(l('direct', 'https://a.b/'), '');
  assert.equal(l('flux', 'https://a.b/cours?id=1#x'), 'https://a.b/cours?id=1'); assert.equal(l('flux', 'file:///c'), '');
});

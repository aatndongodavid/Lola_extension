import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { aTraduire, traduireTableau } from '../src/lib/traduire.js';
import { versLatex, versDocx } from '../src/lib/memoire.js';
import { bulletin } from '../src/lib/sante.js';
import { proposer, appliquer, codeNettoyage } from '../src/lib/nettoyer.js';
import { indexLieux } from '../src/lib/lieux.js';
import { preparer } from '../src/lib/exports.js';

const cartes = JSON.parse(readFileSync(new URL('../src/donnees/cartes.json', import.meta.url)));
const T = (entetes, ...lignes) => ({ entetes, lignes });

test('traduction : seuls les textes partent au traducteur, une seule fois chacun', async () => {
  const vus = [];
  const t = await traduireTableau(T(['Region', '2020'], ['North', '1,234'], ['North', 'https://a.b'], ['007', '12 %']), async (s) => { vus.push(s); return s.toUpperCase(); });
  assert.deepEqual(vus, ['Region', 'North']);
  assert.deepEqual(t, T(['REGION', '2020'], ['NORTH', '1,234'], ['NORTH', 'https://a.b'], ['007', '12 %']));
  assert.equal(aTraduire('–'), false);
});

const prov = { type: 'web', titre: 'Pop & co', site: 'INS', url: 'https://ins.cm/a_b', consulte: '2026-12-30', titreTableau: 'Taux 50 % des régions' };
test('LaTeX : légende, étiquette, source et caractères spéciaux', () => {
  const x = versLatex(preparer(T(['Région', 'Pop_1'], ['A & B', '1 234,5'], ['C', ''])), prov);
  assert.match(x, /\\caption\{Taux 50 \\% des régions\}/); assert.match(x, /\\label\{tab:taux-50-des-regions\}/);
  assert.match(x, /\\begin\{tabular\}\{lr\}/); assert.match(x, /A \\& B & 1\\,234,5 \\\\/); assert.match(x, /Pop\\_1/);
  assert.match(x, /Source : INS.*\\url\{https:\/\/ins\.cm\/a_b\}/);
});
test('LaTeX : un long tableau passe sur plusieurs pages', () => {
  assert.match(versLatex(preparer(T(['a', 'b'], ...Array.from({ length: 41 }, (_, i) => [`x${i}`, `${i}`]))), prov), /\\begin\{longtable\}/);
});
test('Word : numéro automatique, légende, données et source', () => {
  const z = unzipSync(versDocx(preparer(T(['Région', 'Pop'], ['A & <B>', '1 234,5'])), prov));
  const x = strFromU8(z['word/document.xml']);
  assert.match(x, /SEQ Tableau/); assert.match(x, /Taux 50 % des régions/); assert.match(x, /A &amp; &lt;B&gt;/); assert.match(x, /1\u202f234,5/); assert.match(x, /Source : /);
  assert.ok(z['[Content_Types].xml'] && z['_rels/.rels'] && z['word/styles.xml']);
});

const titres = (b) => b.constats.map((c) => c.genre);
test('bulletin : tableau sain sans constat', () => {
  const b = bulletin(T(['Ville', 'Pop'], ['A', '10'], ['B', '20'], ['Total', '30']));
  assert.deepEqual(titres(b), []);
});
test('bulletin : total faux signalé avec l’écart', () => {
  const b = bulletin(T(['Ville', 'Pop'], ['A', '10'], ['B', '20'], ['Total', '35']));
  assert.deepEqual(titres(b), ['total']); assert.match(b.constats[0].detail, /35.*30/); assert.deepEqual(b.constats[0].cellules, [[2, 1]]);
});
test('bulletin : total en colonne, vérifié seulement si la colonne se comporte comme un total', () => {
  assert.deepEqual(titres(bulletin(T(['V', 'H', 'F', 'Total'], ['A', '1', '2', '3'], ['B', '2', '2', '4'], ['C', '5', '5', '11']))), ['total']);
  assert.deepEqual(titres(bulletin(T(['V', 'H', 'F', 'Total'], ['A', '1', '2', '90'], ['B', '2', '2', '80'], ['C', '5', '5', '70']))), []);
});
test('bulletin : manquants, doublons, valeur aberrante, nombre écrit en texte', () => {
  const l = Array.from({ length: 12 }, (_, i) => [`v${i}`, String(100 + i), String(i + 5)]);
  assert.deepEqual(titres(bulletin(T(['V', 'x', 'y'], ...l, l[0]))), ['doublon']);
  assert.deepEqual(titres(bulletin(T(['V', 'x', 'y'], ...l, ['z', '99999', '6']))), ['aberrante']);
  assert.deepEqual(titres(bulletin(T(['V', 'x', 'y'], ...l, ['z', '', '6']))), ['manquant']);
  assert.deepEqual(titres(bulletin(T(['V', 'x', 'y'], ...l, ['z', 'environ 12', '6']))), ['melange']);
});
test('bulletin : résumé par colonne', () => {
  const c = bulletin(T(['V', 'x'], ['a', '1'], ['b', '3'], ['c', '-'])).colonnes[1];
  assert.deepEqual([c.type, c.manquants, c.min, c.max, c.moyenne, c.mediane], ['nombre', 1, 1, 3, 2, 2]);
});

const lieux = indexLieux(cartes);
test('lieux : français, anglais, préfixes et accents', () => {
  for (const [a, b] of [['Far North', 'Extrême-Nord'], ['extreme nord', 'Extrême-Nord'], ['Région de l’Adamaoua', 'Adamaoua'], ['North-West Region', 'Nord-Ouest']]) assert.equal(lieux.trouver(a, 'cameroun')?.nom, b);
  assert.equal(lieux.trouver('Ivory Coast', 'afrique').nom, 'Côte d\'Ivoire'); assert.equal(lieux.trouver('Paris'), null);
});
test('nettoyage : unités, dates et noms harmonisés', () => {
  const t = T(['Region', 'Surface', 'Date'], ['Far North', '34 263 km²', '25/12/2024'], ['Extrême-Nord', '10 km²', '3 mars 2024'], ['extreme nord ', 'n/a', '2024-01-02'], ['Littoral', '5 km²', '01/02/2024']);
  const p = proposer(t, lieux);
  assert.deepEqual(p.map((x) => x.genre).sort(), ['date', 'nom', 'unite']);
  const r = appliquer(t, p);
  assert.deepEqual(r.entetes, ['Region', 'Surface (km²)', 'Date']);
  assert.deepEqual(r.lignes, [['Extrême-Nord', '34 263', '2024-12-25'], ['Extrême-Nord', '10', '2024-03-03'], ['Extrême-Nord', '', '2024-01-02'], ['Littoral', '5', '2024-02-01']]);
  assert.deepEqual(t.lignes[0][0], 'Far North');
});
test('nettoyage : jour et mois impossibles à départager sont signalés', () => {
  assert.equal(proposer(T(['a', 'd'], ['x', '01/02/2024'], ['y', '03/04/2024']))[0].incertain, true);
  assert.equal(proposer(T(['a', 'd'], ['x', '01/22/2024'], ['y', '03/04/2024']))[0].change['03/04/2024'], '2024-03-04');
});
test('nettoyage : rien à proposer sur un tableau propre, code Python sans injection', () => {
  assert.deepEqual(proposer(T(['a', 'b'], ['x', '1'], ['y', '2']), lieux), []);
  const c = codeNettoyage(proposer(T(['a"\nimport os', 'b'], ['x ', '1 kg'], ['x', '2 kg'])));
  assert.ok(!/^import os/m.test(c)); assert.match(c, /\.rename\(/);
});

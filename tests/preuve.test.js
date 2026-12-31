import test from 'node:test';
import assert from 'node:assert/strict';
import { codePreuve, lireCode, referencer, celluleRef } from '../src/lib/preuve.js';
import { chercherSources, chiffres, extraitAutour } from '../src/lib/sources.js';
import { comparerTableaux, comparerTextes, texteBrut } from '../src/lib/changements.js';
import { reconcilier } from '../src/lib/reconcilier.js';
import { validerSauvegarde, fusionner } from '../src/lib/base.js';
const T = (entetes, ...lignes) => ({ entetes, lignes });
const P = (o = {}) => ({ type: 'web', titre: 'Pop', url: 'https://ins.cm/a', site: 'INS', consulte: '2026-12-30 10:00', sha256: 'ab'.repeat(32), ...o });
const E = (id, donnees, prov = {}, o = {}) => ({ id, projet: 'p1', genre: 'tableau', cree: '2026-12-30T10:00:00.000Z', modifie: '2026-12-30T10:00:00.000Z', note: '', options: { entete: true, nombres: 'auto' }, donnees, provenance: P(prov), ...o });

test('code de preuve : stable, lisible, sans caractères confondables, relu avec sa cellule', () => {
  const a = codePreuve('8c0f7a7e-1111-4222-8333-944445555666');
  assert.match(a, /^LOLA-[0-9A-HJKMNP-TV-Z]{8}$/); assert.equal(a, codePreuve('8c0f7a7e-1111-4222-8333-944445555666')); assert.notEqual(a, codePreuve('x'));
  assert.equal(celluleRef(0, 0), 'A2'); assert.equal(celluleRef(9, 27), 'AB11');
  assert.deepEqual(lireCode(`selon [${a}:C4], on voit`), { code: a, ligne: 2, col: 2 });
  assert.deepEqual(lireCode(a.toLowerCase()), { code: a, ligne: null, col: null }); assert.equal(lireCode('LOLA'), null);
  assert.equal(referencer('903 000', a, 0, 1), `903 000 [${a}:B2]`);
});
test('chiffres d’une phrase : formats, pourcentages, multiplicateurs, années à part', () => {
  assert.deepEqual(chiffres('En 2024, 60 % des 1,2 million de jeunes et 3 500 autres').map((x) => [x.valeur, x.unite]), [[60, '%'], [1200000, ''], [3500, '']]);
});
test('détecteur : retrouve la source, signale l’écart, ignore le hors-sujet', () => {
  const es = [E('1', T(['Groupe', 'Chômage (%)'], ['Jeunes', '58'], ['Adultes', '12'])), E('2', T(['Culture', 'Tonnes'], ['Cacao', '60']))];
  const r = chercherSources('60 % des jeunes sont au chômage', es);
  assert.equal(r.length, 1); assert.equal(r[0].element.id, '1'); assert.deepEqual([r[0].ligne, r[0].col, r[0].valeur, r[0].accord], [0, 1, 58, 'proche']);
  assert.equal(chercherSources('58 % des jeunes sont au chômage', es)[0].accord, 'exact');
  assert.deepEqual(chercherSources('aucun chiffre ici', es), []);
});
test('détecteur : passage d’une page liée', () => {
  const x = extraitAutour('Intro. Le taux de chômage des jeunes atteint 60 % en ville. Fin.', '60 % des jeunes sont au chômage');
  assert.match(x.extrait, /atteint 60 %/); assert.equal(extraitAutour('Il y a 60 voitures.', '60 % des jeunes sont au chômage'), null);
});
test('changements : valeurs, lignes et colonnes', () => {
  const r = comparerTableaux(T(['Région', '2020'], ['A', '10'], ['B', '20'], ['C', '5']), T(['Région', '2020', '2021'], ['B', '25', '1'], ['A', '10', '2'], ['D', '7', '3']));
  assert.deepEqual(r.modifiees, [{ ligne: 'B', colonne: '2020', avant: '20', apres: '25' }]);
  assert.deepEqual([r.ajoutees, r.retirees, r.colonnesAjoutees, r.colonnesRetirees, r.identique], [['D'], ['C'], ['2021'], [], false]);
  assert.equal(comparerTableaux(T(['a'], ['1']), T(['a'], ['1'])).identique, true);
});
test('changements : clés en double comparées dans l’ordre', () => {
  assert.deepEqual(comparerTableaux(T(['a', 'b'], ['x', '1'], ['x', '2']), T(['a', 'b'], ['x', '1'], ['x', '3'])).modifiees.map((m) => [m.avant, m.apres]), [['2', '3']]);
});
test('texte d’une page et lignes changées', () => {
  assert.equal(texteBrut('<style>x{}</style><p>Prix&nbsp;: 5&#160;000 &amp; +</p><script>1<2</script><li>B</li>'), 'Prix : 5 000 & +\nB');
  assert.deepEqual(comparerTextes('a\nb', 'a\nc'), { ajouts: ['c'], retraits: ['b'] });
});
test('réconciliateur : même lieu, valeurs différentes, explications', () => {
  const r = reconcilier('Douala', [E('1', T(['Ville', 'Population 2015'], ['Douala', '2 768 400'])), E('2', T(['Ville', 'Population 2020 (milliers)'], ['Douala', '3 663'])), E('3', T(['Ville', 'Altitude'], ['Douala', '13']))], 'population');
  assert.deepEqual(r.valeurs.map((v) => [v.valeur, v.annee, v.echelle]), [[2768400, '2015', 1], [3663000, '2020', 1000]]);
  assert.ok(Math.abs(r.ecart - 0.323) < 0.001); assert.ok(r.pistes.some((p) => /année/i.test(p)));
});
test('fusion de bibliothèques : sans doublon, la dernière version gagne, les relectures s’additionnent', () => {
  const d = T(['a', 'b'], ['1', '2']);
  const moi = { projets: [{ id: 'p1', nom: 'X', cree: '' }], elements: [E('1', d, {}, { relectures: [{ id: 'r1', nom: 'Awa', statut: 'verifie', commentaire: '', date: '2026-12-30' }] }), E('2', d, { sha256: 'cd'.repeat(32) })] };
  const lui = { projets: [{ id: 'p1', nom: 'X', cree: '' }], elements: [E('1', d, {}, { note: 'neuf', modifie: '2026-12-31T00:00:00.000Z', relectures: [{ id: 'r2', nom: 'Paul', statut: 'revoir', commentaire: 'an ?', date: '2026-12-31' }] }), E('9', d, { sha256: 'cd'.repeat(32) }), E('3', d, { url: 'https://b.c', sha256: 'ef'.repeat(32) })] };
  const r = fusionner(moi, lui);
  assert.deepEqual([r.ajoutes, r.misAJour, r.doublons], [1, 1, 1]);
  const un = r.elements.find((e) => e.id === '1'); assert.equal(un.note, 'neuf'); assert.deepEqual(un.relectures.map((x) => x.id), ['r1', 'r2']);
  assert.deepEqual(r.elements.map((e) => e.id).sort(), ['1', '2', '3']); assert.deepEqual(r.elements.find((e) => e.id === '2').alias, ['9']);
});
test('sauvegarde : les champs inconnus tombent, les nouveaux genres passent', () => {
  const s = validerSauvegarde({ format: 'lola', projets: [{ id: 'p1', nom: 'X', consignes: 'Lire' }], elements: [
    E('1', null, {}, { genre: 'lecture', lecture: { objectif: 'o', x: 'non' }, piege: 1 }), E('2', T(['a'], ['1']), {}, { relectures: [{ id: 'r', nom: 'N', statut: 'pirate', date: 'd' }] }), E('3', null, { url: 'javascript:alert(1)' }, { genre: 'passage', texte: 'T', traduction: 'U', langues: ['en', 'fr'] })],
  temoins: [{ id: '1', html: '<p>a', texte: 'a', image: 'https://espion/x.png', date: 'd' }], cartes: [{ id: 'c', projet: 'p1', question: 'q', reponse: 'r', niveau: 99 }] });
  assert.deepEqual(s.elements[0].lecture, { objectif: 'o', methode: '', resultats: '', limites: '' }); assert.equal('piege' in s.elements[0], false);
  assert.equal(s.elements[1].relectures[0].statut, 'revoir'); assert.equal(s.elements[2].texte, 'T'); assert.equal(s.projets[0].consignes, 'Lire');
  assert.equal(s.temoins[0].image, ''); assert.equal(s.cartes[0].niveau, 5);
});
test('mémoire : chaque code est relu face à la donnée gardée', async () => {
  const { verifierTexte } = await import('../src/lib/preuve.js');
  const e = E('1', T(['Ville', 'Pop'], ['A', '903 000'], ['B', '20'])); const c = codePreuve('1');
  const r = verifierTexte(`La ville compte 903 000 [${c}:B2] habitants. Puis 25 [${c}:B3]. Voir [${c}] et 3 [LOLA-ZZZZZZZZ:B2]. Ligne absente 4 [${c}:B9].`, [e]);
  assert.deepEqual(r.map((x) => x.etat), ['exact', 'different', 'source', 'inconnu', 'absente']); assert.equal(r[1].attendu, 20);
});
test('dossier : une source calculée ou sans adresse se cite sans « Fichier local »', async () => {
  const { apa } = await import('../src/lib/provenance.js'); const { codeExtraction } = await import('../src/lib/exports.js');
  assert.equal(apa({ type: 'calcul', titre: 'Fusion', site: 'Compilation', url: '', consulte: '2026-12-30' }), 'Compilation. (s. d.). Fusion.');
  assert.equal(codeExtraction({ type: 'calcul', code: '# x\n' }), '# x\n');
});

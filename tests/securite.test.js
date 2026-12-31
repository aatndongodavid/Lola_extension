import test from 'node:test';
import assert from 'node:assert/strict';
import { versPandas, versCsv } from '../src/lib/exports.js';
import { validerSauvegarde, fusionner } from '../src/lib/base.js';
import { temoinSur } from '../src/lib/texte.js';

const d = { entetes: ['a'], types: ['texte'], lignes: [['1']] };
test('un fichier reçu ne peut pas glisser de code actif dans le script Pandas', () => {
  for (const nl of ['\n', '\r', '\r\n', '\f', '\u2028']) {
    const py = versPandas(d, { type: 'croise', titre: `t${nl}EVIL()`, url: `u${nl}EVIL()`, consulte: `2026${nl}EVIL()`, code: `x${nl}EVIL()` });
    assert.ok(!py.split(/\r\n|[\n\r\f\u2028]/).some((l) => /^\s*EVIL/.test(l)), JSON.stringify(nl));
  }
});
const el = (x = {}) => ({ id: 'e1', projet: 'p', genre: 'tableau', cree: '2026-01-01', modifie: '2026-01-01', note: '', options: {}, relectures: [], donnees: { entetes: ['a'], lignes: [['1']] }, provenance: { url: 'https://a.test', sha256: 'x' }, ...x });
const bib = (e) => ({ projets: [{ id: 'p', nom: 'P' }], elements: e });
test('une fusion ne remplace jamais un chiffre déjà gardé : la version reçue arrive à part', () => {
  const autre = el({ modifie: '2026-02-01', donnees: { entetes: ['a'], lignes: [['999']] } });
  const r = fusionner(bib([el()]), bib([autre]));
  assert.equal(r.ecarts, 1); assert.ok(!r.elements.some((e) => e.id === 'e1' && e.donnees.lignes[0][0] === '999'));
  const recu = r.elements.find((e) => e.id !== 'e1'); assert.equal(recu.donnees.lignes[0][0], '999'); assert.match(recu.note, /Version reçue/);
  const encore = fusionner(bib([el(), recu]), bib([autre])); assert.equal(encore.elements.length, 0);
});
test('une note plus récente passe toujours', () => {
  const r = fusionner(bib([el()]), bib([el({ modifie: '2026-02-01', note: 'relu' })])); assert.equal(r.elements[0].note, 'relu'); assert.equal(r.ecarts, 0);
});
test('la copie témoin exportée bloque les scripts, même venue d’un fichier reçu', () => {
  const h = temoinSur('<!doctype html><html><head><meta http-equiv="refresh" content="0;url=https://x.test"></head><body><script>evil()</script></body></html>');
  assert.match(h, /^<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">/); assert.doesNotMatch(h, /refresh/i);
});
test('CSV : une formule cachée devient du texte, les vrais nombres ne changent pas', () => {
  assert.equal(versCsv({ entetes: ['a'], lignes: [['=HYPERLINK("http://x")'], ['-5'], ['+3 %'], ['@nom'], ["+cmd|' /C calc'!A0"]] }), 'a\r\n"\'=HYPERLINK(""http://x"")"\r\n-5\r\n+3 %\r\n@nom\r\n\'+cmd|\' /C calc\'!A0\r\n');
});

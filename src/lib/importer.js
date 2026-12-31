// Lecture de CSV et d'Excel, sans dépendance de plus.
import { unzipSync, strFromU8 } from '../../vendor/fflate.js';
import { entetesUniques } from './exports.js';
const finir = (g) => { const p = g.filter((l) => l.some((v) => v !== '')); if (!p.length) throw new Error('Ce fichier ne contient aucune donnée.'); const n = Math.max(...p.map((l) => l.length)); const [t, ...r] = p.map((l) => Array.from({ length: n }, (_, i) => l[i] ?? '')); return { entetes: entetesUniques(t), lignes: r }; };
export function lireCsv(texte) {
  const s = texte.replace(/^\ufeff/, ''); const une = s.slice(0, s.search(/\r?\n|$/)).replace(/"[^"]*"/g, ''); const sep = [';', '\t', ','].map((c) => [c, une.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const g = [[]]; let c = ''; let dedans = false;
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (dedans) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else dedans = false; } else c += x; } else if (x === '"' && !c) dedans = true;
    else if (x === sep) { g.at(-1).push(c); c = ''; } else if (x === '\n') { g.at(-1).push(c.replace(/\r$/, '')); c = ''; g.push([]); } else c += x;
  }
  g.at(-1).push(c); return finir(g);
}
const dexml = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, x, d, n) => (n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n] : String.fromCodePoint(x ? parseInt(x, 16) : Number(d))));
const textes = (x) => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => dexml(m[1])).join('');
export function lireXlsx(octets) {
  let total = 0; const z = unzipSync(octets, { filter: (f) => { if (!/^xl\/(worksheets\/[^/]+\.xml|sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(f.name)) return false; total += f.originalSize; if (total > 200e6) throw new Error('Fichier Excel trop volumineux.'); return true; } });
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(strFromU8(z['xl/workbook.xml'] || new Uint8Array()))?.[1]; const rel = [...strFromU8(z['xl/_rels/workbook.xml.rels'] || new Uint8Array()).matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`));
  const cible = /Target="([^"]+)"/.exec(rel || '')?.[1]?.replace(/^\/?(xl\/)?/, 'xl/'); const f = z[cible] || z['xl/worksheets/sheet1.xml']; if (!f) throw new Error('Ce fichier n’est pas un classeur Excel lisible.');
  const part = z['xl/sharedStrings.xml'] ? [...strFromU8(z['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textes(m[1])) : []; const g = [];
  for (const r of strFromU8(f).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const l = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1]; const i = ref ? [...ref].reduce((s, x) => s * 26 + x.charCodeAt(0) - 64, 0) - 1 : l.length; const t = /\bt="(\w+)"/.exec(c[1])?.[1]; const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1] ?? '';
      l[i] = t === 's' ? part[Number(v)] ?? '' : t === 'inlineStr' ? textes(c[2] || '') : t === 'b' ? (v === '1' ? 'VRAI' : 'FAUX') : dexml(v);
    }
    g.push(Array.from(l, (v) => v ?? ''));
  }
  return finir(g);
}
export const lireTableau = async (fichier) => (/\.(xlsx|xlsm)$/i.test(fichier.name) ? lireXlsx(new Uint8Array(await fichier.arrayBuffer())) : lireCsv(await fichier.text()));

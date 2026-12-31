// Tableaux prêts pour un mémoire : numérotés, légendés et sourcés.
import { zipSync, strToU8 } from '../../vendor/fflate.js';
import { apaSegments } from './provenance.js';
import { slug } from './exports.js';
import { echapper, nombreFr, uneLigne } from './texte.js';

const aff = (v) => (v === null || v === undefined ? '' : typeof v === 'number' ? nombreFr(v) : uneLigne(v));
const legende = (p) => uneLigne(p.legende || p.titreTableau || p.titre || 'Sans titre');
const TEX = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '\u202f': '\\,', '\u00a0': '~', '−': '$-$', '≤': '$\\leq$', '≥': '$\\geq$', '²': '\\textsuperscript{2}', '³': '\\textsuperscript{3}', '’': "'", '…': '\\ldots{}' };
const tex = (s) => String(s).replace(/[\\{}&%$#_~^\u202f\u00a0−≤≥²³’…]/g, (c) => TEX[c] || `\\${c}`);

export function versLatex(d, p) {
  const long = d.lignes.length > 40;
  const cols = d.types.map((t) => (t === 'nombre' ? 'r' : 'l')).join('');
  const rang = (l) => `  ${l.map((v) => tex(aff(v))).join(' & ')} \\\\`;
  const tete = `  ${d.entetes.map((e) => `\\textbf{${tex(uneLigne(e))}}`).join(' & ')} \\\\`;
  const source = `Source : ${apaSegments(p).map((s) => { const t = s.t.replace(/https?:\/\/\S+$/, (u) => `\u0001${u}\u0002`); const x = t.split(/[\u0001\u0002]/); const r = x.map((y, i) => (i === 1 ? `\\url{${y.replace(/[{}\\]/g, encodeURIComponent)}}` : tex(y))).join(''); return s.i ? `\\emph{${r}}` : r; }).join('')}`;
  const titre = `\\caption{${tex(legende(p))}}\n  \\label{tab:${slug(legende(p), 40)}}`;
  const entete = `% Dans le préambule : \\usepackage{booktabs,hyperref${long ? ',longtable' : ''}}\n`;
  if (long) return `${entete}\\begin{longtable}{${cols}}\n  ${titre} \\\\\n  \\toprule\n${tete}\n  \\midrule\n  \\endfirsthead\n  \\toprule\n${tete}\n  \\midrule\n  \\endhead\n${d.lignes.map(rang).join('\n')}\n  \\bottomrule\n\\end{longtable}\n\\noindent{\\footnotesize ${source}}\n`;
  return `${entete}\\begin{table}[htbp]\n  \\centering\n  ${titre}\n  \\begin{tabular}{${cols}}\n  \\toprule\n${tete}\n  \\midrule\n${d.lignes.map(rang).join('\n')}\n  \\bottomrule\n  \\end{tabular}\n\n  \\smallskip\n  {\\footnotesize ${source}}\n\\end{table}\n`;
}

// eslint-disable-next-line no-control-regex
const xml = (s) => echapper(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''));
export function versDocx(d, p) {
  if (d.entetes.length > 63) throw new Error('Word accepte 63 colonnes au plus. Utilise l’export Excel.');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'; const P = 'http://schemas.openxmlformats.org/package/2006';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'; const e = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const run = (t, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
  const bord = (c, s) => `<w:${c} w:val="single" w:sz="${s}" w:space="0" w:color="2B1038"/>`;
  const large = Math.floor(9000 / d.entetes.length);
  const cel = (v, c, tete) => `<w:tc><w:tcPr><w:tcW w:w="${large}" w:type="dxa"/>${tete ? `<w:tcBorders>${bord('bottom', 6)}</w:tcBorders>` : ''}</w:tcPr><w:p><w:pPr><w:pStyle w:val="Cellule"/>${d.types[c] === 'nombre' ? '<w:jc w:val="right"/>' : ''}</w:pPr>${run(aff(v), tete ? '<w:b/>' : '')}</w:p></w:tc>`;
  const rang = (l, tete) => `<w:tr><w:trPr><w:cantSplit/>${tete ? '<w:tblHeader/>' : ''}</w:trPr>${l.map((v, c) => cel(v, c, tete)).join('')}</w:tr>`;
  const doc = `${e}<w:document xmlns:w="${W}"><w:body><w:p><w:pPr><w:pStyle w:val="Caption"/><w:keepNext/></w:pPr>${run('Tableau ')}<w:fldSimple w:instr=" SEQ Tableau \\* ARABIC ">${run('1')}</w:fldSimple>${run(`. ${legende(p)}`)}</w:p>`
    + `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${bord('top', 12)}${bord('bottom', 12)}</w:tblBorders></w:tblPr><w:tblGrid>${d.entetes.map(() => `<w:gridCol w:w="${large}"/>`).join('')}</w:tblGrid>${rang(d.entetes, true)}${d.lignes.map((l) => rang(l, false)).join('')}</w:tbl>`
    + `<w:p><w:pPr><w:pStyle w:val="Source"/></w:pPr>${run('Source : ')}${apaSegments(p).map((s) => run(s.t, s.i ? '<w:i/>' : '')).join('')}</w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const style = (id, nom, pp, rp) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nom}"/><w:basedOn w:val="Normal"/><w:pPr>${pp}</w:pPr><w:rPr>${rp}</w:rPr></w:style>`;
  const D = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  return zipSync({
    '[Content_Types].xml': strToU8(`${e}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${D}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${D}.styles+xml"/></Types>`),
    '_rels/.rels': strToU8(`${e}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/_rels/document.xml.rels': strToU8(`${e}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/></Relationships>`),
    'word/styles.xml': strToU8(`${e}<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style>${style('Caption', 'caption', '<w:spacing w:before="200" w:after="100"/>', '<w:b/><w:sz w:val="20"/>')}${style('Cellule', 'Cellule Lola', '<w:spacing w:before="40" w:after="40"/>', '<w:sz w:val="19"/>')}${style('Source', 'Source Lola', '<w:spacing w:before="80" w:after="200"/>', '<w:sz w:val="17"/>')}</w:styles>`),
    'word/document.xml': strToU8(doc),
  });
}
/** Version à coller dans Word, Google Docs ou LibreOffice. */
export function versHtml(d, p) {
  const c = (b, v, i, st = '') => `<${b} style="padding:3px 8px;text-align:${d.types[i] === 'nombre' ? 'right' : 'left'};${st}">${echapper(aff(v))}</${b}>`;
  return `<p><b>Tableau. ${echapper(legende(p))}</b></p><table style="border-collapse:collapse;border-top:1.5pt solid;border-bottom:1.5pt solid"><thead><tr>${d.entetes.map((v, i) => c('th', v, i, 'border-bottom:.75pt solid')).join('')}</tr></thead><tbody>${d.lignes.map((l) => `<tr>${l.map((v, i) => c('td', v, i)).join('')}</tr>`).join('')}</tbody></table><p><small>Source : ${apaSegments(p).map((s) => (s.i ? `<i>${echapper(s.t)}</i>` : echapper(s.t))).join('')}</small></p>`;
}

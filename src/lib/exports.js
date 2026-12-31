import { zipSync, strToU8 } from '../../vendor/fflate.js';
import { convertir } from './nombres.js';

export function entetesUniques(entetes) {
  const vus = new Set();
  return entetes.map((e, i) => {
    const base = String(e ?? '').trim() || `colonne_${i + 1}`;
    let nom = base;
    for (let n = 2; vus.has(nom); n++) nom = `${base}_${n}`;
    vus.add(nom);
    return nom;
  });
}

/** Texte du tableau tel qu'affiché : titres uniques, première ligne reprise si elle n'est pas un titre. */
export function brut(t, { entete = true } = {}) {
  const nb = Math.max(t.entetes.length, ...t.lignes.slice(0, 1).map((l) => l.length), 1);
  const entetes = entetesUniques(entete ? t.entetes : Array(nb).fill(''));
  return { entetes, lignes: entete ? t.lignes : [t.entetes, ...t.lignes].filter((l) => l.some((c) => c !== '')) };
}
export function preparer(t, { entete = true, nombres = 'auto' } = {}) {
  const b = brut(t, { entete });
  return { entetes: b.entetes, ...convertir(b.lignes, b.entetes.length, nombres) };
}

const champ = (v, sep) => {
  const s = v === null || v === undefined ? '' : String(v);
  return s.includes(sep) || /["\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const ligneCsv = (l, sep) => (l.length === 1 && (l[0] === '' || l[0] === null) ? '""' : l.map((v) => champ(v, sep)).join(sep));

/** Une cellule du web qui ressemble à une formule serait exécutée par Excel à l'ouverture : l'apostrophe la garde en texte. */
const sansFormule = (v) => (typeof v === 'string' && /^(=|[+\-@][^|]*\|[^!]*!|[+\-@]\s*[A-Za-z][\w.]*\()/.test(v) ? `'${v}` : v);
export const versCsv = (d, sep = ',') => [d.entetes, ...d.lignes].map((l) => ligneCsv(l.map(sansFormule), sep)).join('\r\n') + '\r\n';

export async function empreinte(t) {
  const texte = versCsv({ entetes: t.entetes, lignes: t.lignes });
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Excel ----------
const xml = (s) => String(s)
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const lettre = (n) => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const cellule = (v, l, c, style) => {
  if (v === null || v === undefined || v === '') return '';
  const r = `${lettre(c)}${l}`;
  return typeof v === 'number'
    ? `<c r="${r}"><v>${v}</v></c>`
    : `<c r="${r}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xml(String(v).slice(0, 32000))}</t></is></c>`;
};
function feuille(lignes, { titre = false } = {}) {
  const largeur = [];
  for (const l of lignes.slice(0, 200)) l.forEach((v, c) => { largeur[c] = Math.min(60, Math.max(largeur[c] || 8, String(v ?? '').length + 2)); });
  const cols = largeur.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const gel = titre ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  const corps = lignes.map((l, i) => `<row r="${i + 1}">${l.map((v, c) => cellule(v, i + 1, c, (titre && i === 0) || (!titre && c === 0) ? 1 : 0)).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${gel}${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${corps}</sheetData></worksheet>`;
}
export function versXlsx(d, fiche) {
  if (d.lignes.length > 1048575 || d.entetes.length > 16384) throw new Error('Tableau trop grand pour Excel. Utilise le CSV.');
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const P = 'http://schemas.openxmlformats.org/package/2006';
  const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const e = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zipSync({
    '[Content_Types].xml': strToU8(`${e}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${T}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/></Types>`),
    '_rels/.rels': strToU8(`${e}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`${e}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="Données" sheetId="1" r:id="rId1"/><sheet name="Provenance" sheetId="2" r:id="rId2"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${e}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${R}/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(`${e}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
    'xl/worksheets/sheet1.xml': strToU8(feuille([d.entetes, ...d.lignes], { titre: true })),
    'xl/worksheets/sheet2.xml': strToU8(feuille(fiche)),
  });
}

// ---------- Python ----------
const py = (s) => JSON.stringify(String(s ?? '')); // une chaîne JSON est aussi une chaîne Python valide
const uneLigne = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export function codeExtraction(p) {
  if (!['web', 'pdf'].includes(p.type)) return p.code || `# Source : ${uneLigne(p.url || p.titre)}\n`;
  if (p.type === 'pdf') {
    const local = !/^https?:/.test(p.url);
    return `# Réextraction depuis le PDF (pip install pandas pdfplumber requests)
# La détection des colonnes peut différer légèrement de celle de Lola.
from io import BytesIO
import pandas as pd
import pdfplumber
${local ? '' : 'import requests\n'}
${local ? `source = ${py(p.url)}  # adapte le chemin du fichier` : `URL = ${py(p.url)}\nreponse = requests.get(URL, timeout=60)\nreponse.raise_for_status()\nsource = BytesIO(reponse.content)`}
with pdfplumber.open(source) as pdf:
    page = pdf.pages[${p.page - 1}]  # page ${p.page}
    lignes = page.extract_table({"vertical_strategy": "text", "horizontal_strategy": "text"})
df_source = pd.DataFrame(lignes)
`;
  }
  return `# Réextraction depuis la page (pip install pandas requests beautifulsoup4 lxml)
# Si la page construit le tableau en JavaScript ou exige une connexion, il sera absent ici.
from io import StringIO
import pandas as pd
import requests
from bs4 import BeautifulSoup

URL = ${py(p.urlExtraction || p.url)}
SELECTEUR = ${py(p.selecteur)}
reponse = requests.get(URL, headers={"User-Agent": "Mozilla/5.0"}, timeout=60)
reponse.raise_for_status()
tableau = BeautifulSoup(reponse.content, "lxml").select_one(SELECTEUR)
if tableau is None:
    raise SystemExit("Tableau introuvable : la page a changé ou dépend de JavaScript.")
df_source = pd.read_html(StringIO(str(tableau)))[0]
`;
}

export function versPandas(d, p) {
  const texte = d.entetes.filter((_, i) => d.types[i] === 'texte');
  const lignes = [d.entetes, ...d.lignes].map((l) => `    ${py(ligneCsv(l, ',') + '\n')}`).join('\n');
  const reextraction = codeExtraction(p).trimEnd().split(/\r\n|[\n\r\f\v\u0085\u2028\u2029]/).map((l) => (l ? `# ${l}` : '#')).join('\n');
  return `# ${uneLigne(p.titreTableau || p.titre)}
# Source : ${uneLigne(p.url)}
# Consulté le : ${uneLigne(p.consulte)}
# Extrait avec Lola
from io import StringIO
import pandas as pd

DONNEES = (
${lignes}
)
TEXTE = [${texte.map(py).join(', ')}]
df = pd.read_csv(StringIO(DONNEES), dtype={c: "string" for c in TEXTE}, keep_default_na=False, na_values=[""])

if __name__ == "__main__":
    print(df.head())

# ----- Pour refaire l'extraction depuis la source -----
${reextraction}
`;
}

export const slug = (s, max = 60) => (String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '') || 'sans-titre').toLowerCase();
export { zipSync, strToU8 };

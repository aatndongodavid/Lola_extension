// Nettoyage proposé puis appliqué : chaque changement est visible, réversible et traduit en Python.
import { convertir, MANQUANT, net } from './nombres.js';
import { cle, uneLigne } from './texte.js';

const MOIS = {};
[['janvier', 'january', 'jan', 'janv'], ['fevrier', 'february', 'feb', 'fevr', 'fev'], ['mars', 'march', 'mar'], ['avril', 'april', 'apr', 'avr'], ['mai', 'may'], ['juin', 'june', 'jun'], ['juillet', 'july', 'jul', 'juil'],
  ['aout', 'august', 'aug'], ['septembre', 'september', 'sep', 'sept'], ['octobre', 'october', 'oct'], ['novembre', 'november', 'nov'], ['decembre', 'december', 'dec']].forEach((l, i) => l.forEach((m) => { MOIS[m] = i + 1; }));
const iso = (a, m, j) => { const d = new Date(Date.UTC(a, m - 1, j)); return d.getUTCMonth() === m - 1 && d.getUTCDate() === Number(j) && a > 999 ? d.toISOString().slice(0, 10) : null; };

function dates(vals) {
  const chiffres = vals.map((v) => /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v)).filter(Boolean);
  const jourDevant = chiffres.some((m) => m[1] > 12); const moisDevant = chiffres.some((m) => m[2] > 12);
  const lire = (v) => {
    let m;
    if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(v))) return iso(m[1], m[2], m[3]);
    if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v))) return moisDevant && !jourDevant ? iso(m[3], m[1], m[2]) : iso(m[3], m[2], m[1]);
    const k = cle(v);
    if ((m = /^(\d{1,2})(?:er|st|nd|rd|th)? ([a-z]+) (\d{4})$/.exec(k)) && MOIS[m[2]]) return iso(m[3], MOIS[m[2]], m[1]);
    if ((m = /^([a-z]+) (\d{1,2})(?:st|nd|rd|th)? (\d{4})$/.exec(k)) && MOIS[m[1]]) return iso(m[3], MOIS[m[1]], m[2]);
    return null;
  };
  return { lire, incertain: chiffres.length > 0 && jourDevant === moisDevant };
}

/** Propositions indépendantes : { col, colonne, genre, change: { avant: après }, entete?, incertain?, exemple }. */
export function proposer(t, lieux = null) {
  const sorties = [];
  const { types } = convertir(t.lignes, t.entetes.length);
  t.entetes.forEach((colonne, col) => {
    if (types[col] === 'nombre') return;
    const bruts = [...new Set(t.lignes.map((l) => String(l[col] ?? '')))];
    const pleins = bruts.filter((v) => !MANQUANT.test(net(v)));
    if (!pleins.length) return;
    const ajouter = (genre, paires, plus = {}) => {
      const change = Object.fromEntries(paires.filter(([a, b]) => a !== b));
      const [a, b] = Object.entries(change)[0] || [];
      if (a !== undefined) sorties.push({ col, colonne, genre, change, exemple: `${uneLigne(a)} → ${b || 'vide'}`, ...plus });
      return a !== undefined;
    };
    const u = pleins.map((v) => /^([+-]?\d[\d\s.,\u00a0\u202f]*?)\s*([^\d\s.,+-][^\d]{0,11})$/u.exec(net(v)));
    if (pleins.length > 1 && u.every(Boolean) && new Set(u.map((m) => m[2].trim())).size === 1) {
      const unite = u[0][2].trim();
      ajouter('unite', [...pleins.map((v, i) => [v, u[i][1].trim()]), ...bruts.filter((v) => !pleins.includes(v)).map((v) => [v, ''])], { unite, entete: colonne.includes(unite) ? colonne : `${colonne} (${unite})`.trim() });
      return;
    }
    const d = dates(pleins.map(net)); const lues = pleins.map((v) => d.lire(net(v)));
    if (lues.filter(Boolean).length >= Math.max(1, pleins.length * 0.6)) { ajouter('date', pleins.map((v, i) => [v, lues[i] || v]), { incertain: d.incertain }); return; }
    // Noms : lieux connus, sinon variantes d'écriture dans la colonne.
    const carte = lieux && pleins.length > 1 ? lieux.meilleure(pleins) : null;
    const geo = carte && carte.trouves > 1 && carte.part >= 0.6 ? carte.carte : null;
    const compte = new Map(); for (const l of t.lignes) { const v = uneLigne(l[col]); compte.set(v, (compte.get(v) || 0) + 1); }
    const groupes = Map.groupBy(pleins.map(uneLigne), cle);
    const accents = (s) => s.normalize('NFD').length - s.length;
    const elu = (v) => (geo && lieux.trouver(v, geo)?.nom) || [...(groupes.get(cle(v)) || [uneLigne(v)])].sort((a, b) => compte.get(b) - compte.get(a) || accents(b) - accents(a) || a.localeCompare(b))[0];
    ajouter('nom', pleins.map((v) => [v, cle(v) ? elu(v) : uneLigne(v)]));
  });
  return sorties;
}

export function appliquer(t, propositions) {
  const par = new Map(propositions.map((p) => [p.col, p]));
  return {
    entetes: t.entetes.map((e, c) => par.get(c)?.entete ?? e),
    lignes: t.lignes.map((l) => l.map((v, c) => { const ch = par.get(c)?.change; return ch && Object.hasOwn(ch, v) ? ch[v] : v; })),
  };
}

const py = (s) => JSON.stringify(String(s ?? ''));
export function codeNettoyage(propositions) {
  const corps = propositions.map((p) => {
    const num = p.genre === 'unite' ? convertir(Object.values(p.change).map((v) => [v]), 1) : null;
    const vals = Object.entries(p.change).map(([a, b], i) => `        ${py(a)}: ${num?.types[0] === 'nombre' ? num.lignes[i][0] ?? 'None' : py(b)},`);
    return `    df[${py(p.colonne)}] = df[${py(p.colonne)}].${num ? 'map' : 'replace'}({\n${vals.join('\n')}\n    })${p.entete && p.entete !== p.colonne ? `\n    df = df.rename(columns={${py(p.colonne)}: ${py(p.entete)}})` : ''}`;
  });
  return `# Nettoyage proposé par Lola, à appliquer au tableau d'origine lu en texte (dtype=str)\nimport pandas as pd\n\n\ndef nettoyer(df: pd.DataFrame) -> pd.DataFrame:\n    df = df.copy()\n${corps.join('\n')}${corps.length ? '\n' : ''}    return df\n`;
}

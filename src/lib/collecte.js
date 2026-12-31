// Collecte raisonnable : 50 pages au plus, une à la fois, dans les limites annoncées par le site.
export const MAX_PAGES = 50;
function groupe(txt) {
  const groupes = []; let g = null; let regles = true;
  for (const brut of String(txt || '').split(/\r?\n/)) {
    const m = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(brut.replace(/#.*/, '')); if (!m) continue; const k = m[1].toLowerCase();
    if (k === 'user-agent') { if (regles) { g = { agents: [], r: [], attente: 0 }; groupes.push(g); regles = false; } g.agents.push(m[2].toLowerCase()); } else if (g) { regles = true; if (k === 'allow' || k === 'disallow') g.r.push({ ok: k === 'allow', c: m[2] }); if (k === 'crawl-delay') g.attente = Number(m[2]) || 0; }
  }
  return groupes.filter((x) => x.agents.includes('*')).reduce((a, x) => ({ r: [...a.r, ...x.r], attente: Math.max(a.attente, x.attente) }), { r: [], attente: 0 });
}
export function robotsAutorise(txt, url) {
  const u = new URL(url); const chemin = u.pathname + u.search; let best = { n: -1, ok: true };
  for (const { ok, c } of groupe(txt).r) {
    if (!c) continue;
    const re = new RegExp(`^${c.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\$(?!$)/g, '\\$')}`);
    if (re.test(chemin) && (c.length > best.n || (c.length === best.n && ok))) best = { n: c.length, ok };
  }
  return best.ok;
}
export const attenteRobots = (txt) => Math.min(30000, Math.max(3000, groupe(txt).attente * 1000));
/** Adresses collées, une ou plusieurs par ligne. {1-20} développe une suite de pages. */
export function adresses(texte, max = MAX_PAGES) {
  const r = new Set();
  for (const brut of String(texte).split(/\s+/)) {
    if (!/^https?:\/\/\S+$/i.test(brut)) continue; const m = /\{(\d+)-(\d+)\}/.exec(brut); const a = m ? Number(m[1]) : 0; const b = m ? Math.min(Number(m[2]), a + max - 1) : 0;
    for (let i = a; i <= b && r.size < max; i++) { try { r.add(new URL(m ? brut.replace(m[0], i) : brut).href); } catch { /* adresse invalide */ } }
  }
  return [...r];
}

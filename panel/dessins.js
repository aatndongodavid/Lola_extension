// Graphiques et cartes en SVG. Couleurs contrôlées pour le clair et le sombre.
import { graduations } from '../src/lib/graphique.js';
import { chemins, classes } from '../src/lib/carte.js';
import { h } from './commun.js';
const THEMES = {
  clair: { fond: '#ffffff', encre: '#2b1038', doux: '#6c5873', trait: '#e4d8de', serie: '#c23a00', vide: '#ece5e9', rampe: ['#ffdccb', '#ffb08a', '#f4814e', '#c94712', '#862800'] },
  sombre: { fond: '#281433', encre: '#f8efec', doux: '#bda9c3', trait: '#452c51', serie: '#e8622a', vide: '#3a2446', rampe: ['#5a2b1a', '#8a3d1a', '#bd4f1e', '#ec7a47', '#ffb594'] },
};
export const theme = () => (matchMedia('(prefers-color-scheme: dark)').matches ? THEMES.sombre : THEMES.clair);
const N = 'http://www.w3.org/2000/svg';
const s = (t, a = {}, ...e) => { const x = document.createElementNS(N, t); for (const [k, v] of Object.entries(a)) x.setAttribute(k, v); x.append(...e.flat()); return x; };
const fr = (n) => n.toLocaleString('fr', { maximumFractionDigits: 2 });
const court = (n) => (Math.abs(n) >= 10000 ? n.toLocaleString('fr', { notation: 'compact', maximumFractionDigits: 1 }) : fr(n));
const POLICE = 'Inter,"Segoe UI",system-ui,sans-serif';
const couper = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const texte = (c, x, y, t, a = {}) => s('text', { x, y, fill: c.encre, 'font-size': 12, 'font-family': POLICE, ...a }, t);

function barres(d, L, c) {
  const pas = 26; const H = d.points.length * pas + 8; const g = Math.min(L * 0.38, Math.max(...d.points.map((p) => Math.min(24, p.x.length))) * 6.8 + 10);
  const max = Math.max(0, ...d.points.map((p) => p.y)); const min = Math.min(0, ...d.points.map((p) => p.y)); const droite = Math.max(...d.points.map((p) => fr(p.y).length)) * 7 + 12;
  const e = (L - g - droite - (min < 0 ? droite : 0)) / ((max - min) || 1); const zero = g + (min < 0 ? droite : 0) - min * e;
  const r = s('svg', { viewBox: `0 0 ${L} ${H}`, width: L, height: H, role: 'img', 'aria-label': `${d.nomY} par ${d.nomX}` });
  d.points.forEach((p, i) => {
    const y = i * pas + 6; const l = Math.max(1, Math.abs(p.y) * e); const k = Math.min(4, l); const ht = 18;
    const forme = p.y >= 0 ? `M${zero} ${y}h${l - k}a${k} ${k} 0 0 1 ${k} ${k}v${ht - 2 * k}a${k} ${k} 0 0 1 ${-k} ${k}h${-(l - k)}z` : `M${zero} ${y}h${-(l - k)}a${k} ${k} 0 0 0 ${-k} ${k}v${ht - 2 * k}a${k} ${k} 0 0 0 ${k} ${k}h${l - k}z`;
    r.append(s('g', { 'data-info': `${p.x} : ${fr(p.y)}` }, s('rect', { x: 0, y: y - 4, width: L, height: pas, fill: 'transparent' }), texte(c, 0, y + 13, couper(p.x, 24), { 'data-max': g - 8 }), s('path', { d: forme, fill: c.serie }), texte(c, p.y >= 0 ? zero + l + 6 : zero - l - 6, y + 13, fr(p.y), { 'text-anchor': p.y >= 0 ? 'start' : 'end' })));
  });
  r.append(s('line', { x1: zero, x2: zero, y1: 0, y2: H, stroke: c.trait })); return r;
}
function courbe(d, L, c) {
  const H = 230; const v = d.points.map((p) => p.y); const lo = Math.min(...v); const t = graduations(lo > 0 && lo > Math.max(...v) * 0.7 ? lo : Math.min(0, lo), Math.max(...v)); const [a, b] = [t[0], t.at(-1)];
  const g = Math.max(...t.map((x) => court(x).length)) * 7 + 10; const temps = d.points.map((p) => (/^\d{4}$/.test(p.x) ? Number(p.x) : Date.parse(p.x.length === 7 ? `${p.x}-01` : p.x))); const t0 = temps[0]; const t1 = temps.at(-1);
  const X = (i) => g + (t1 === t0 ? 0.5 : (temps[i] - t0) / (t1 - t0)) * (L - g - 34); const Y = (y) => 10 + (1 - (y - a) / (b - a)) * (H - 40);
  const r = s('svg', { viewBox: `0 0 ${L} ${H}`, width: L, height: H, role: 'img', 'aria-label': `${d.nomY} selon ${d.nomX}` });
  for (const x of t) r.append(s('line', { x1: g, x2: L - 8, y1: Y(x), y2: Y(x), stroke: c.trait }), texte(c, g - 6, Y(x) + 4, court(x), { 'text-anchor': 'end', fill: c.doux, 'font-size': 11 }));
  const saut = Math.ceil(d.points.length / Math.max(2, Math.floor((L - g) / 62)));
  d.points.forEach((p, i) => { if (i % saut === 0) r.append(texte(c, X(i), H - 8, p.x, { 'text-anchor': 'middle', fill: c.doux, 'font-size': 11 })); });
  r.append(s('path', { d: d.points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(''), fill: 'none', stroke: c.serie, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  d.points.forEach((p, i) => { const l = (L - g) / d.points.length; r.append(s('g', { 'data-info': `${p.x} : ${fr(p.y)}` }, s('rect', { x: X(i) - l / 2, y: 0, width: l, height: H - 24, fill: 'transparent' }), d.points.length <= 40 || i === d.points.length - 1 ? s('circle', { cx: X(i), cy: Y(p.y), r: 4, fill: c.serie, stroke: c.fond, 'stroke-width': 2 }) : [])); });
  const n = d.points.length - 1; r.append(texte(c, X(n), Y(v[n]) - 10, court(v[n]), { 'text-anchor': 'middle', 'font-weight': 600 })); return r;
}
function carte(d, L, c) {
  const z = chemins(d.zones, L, 430); const f = classes([...d.valeurs.values()]); const k = f.bornes.length; const teinte = (i) => c.rampe[k === 1 ? 2 : Math.round((i * 4) / (k - 1))]; const HL = k * 20 + 24;
  const r = s('svg', { viewBox: `0 0 ${L} ${z.h + HL + 12}`, width: L, height: z.h + HL + 12, role: 'img', 'aria-label': `Carte : ${d.nomY}` }); const g = s('g', { transform: `translate(${(L - z.l) / 2} 0)` });
  for (const x of z.zones) { const v = d.valeurs.get(x.nom); g.append(s('path', { d: x.d, fill: v === undefined ? c.vide : teinte(f(v)), stroke: c.fond, 'stroke-width': 1.2, 'data-info': `${x.nom} : ${v === undefined ? 'pas de donnée' : fr(v)}` })); }
  r.append(g);
  [...f.bornes.map(([a, b], i) => [teinte(i), a === b ? fr(a) : `${fr(a)} à ${fr(b)}`]), [c.vide, 'Pas de donnée']].forEach(([co, t], i) => r.append(s('rect', { x: 0, y: z.h + 10 + i * 20, width: 14, height: 14, rx: 3, fill: co }), texte(c, 21, z.h + 21 + i * 20, t)));
  return r;
}
const FORMES = { barres, courbe, carte };
/** Dessin avec infobulle au survol, et exports SVG et PNG sur fond clair. */
export function dessiner(forme, donnees, largeur = 340) {
  const svg = FORMES[forme](donnees, largeur, theme()); const bulle = h('div', { className: 'bulle', hidden: true }); const boite = h('div', { className: 'dessin' }, svg, bulle);
  svg.addEventListener('pointermove', (e) => { const x = e.target.closest('[data-info]'); bulle.hidden = !x; if (!x) return; bulle.textContent = x.dataset.info; const r = boite.getBoundingClientRect(); bulle.style.left = `${Math.max(0, Math.min(r.width - bulle.offsetWidth, e.clientX - r.left - bulle.offsetWidth / 2))}px`; bulle.style.top = `${Math.max(0, e.clientY - r.top - 36)}px`; });
  svg.addEventListener('pointerleave', () => { bulle.hidden = true; });
  requestAnimationFrame(() => svg.querySelectorAll('[data-max]').forEach((t) => { while (t.getComputedTextLength() > Number(t.dataset.max) && t.textContent.length > 3) t.textContent = `${t.textContent.replace(/…$/, '').slice(0, -1)}…`; }));
  return boite;
}
export function svgExport(forme, donnees, titre, source) {
  const L = 760; const c = THEMES.clair; const d = FORMES[forme](donnees, L, c); const H = Number(d.getAttribute('height')); d.setAttribute('x', 20); d.setAttribute('y', 50); d.querySelectorAll('[data-info]').forEach((x) => x.removeAttribute('data-info'));
  const r = s('svg', { xmlns: N, viewBox: `0 0 ${L + 40} ${H + 90}`, width: L + 40, height: H + 90 }, s('rect', { width: '100%', height: '100%', fill: c.fond }), texte(c, 20, 30, couper(titre, 90), { 'font-size': 17, 'font-weight': 600 }), d, texte(c, 20, H + 74, couper(`Source : ${source}`, 125), { fill: c.doux, 'font-size': 11 }));
  return new XMLSerializer().serializeToString(r);
}
export async function pngDepuisSvg(svg) {
  const i = new Image(); i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await i.decode(); const c = h('canvas', { width: i.width * 2, height: i.height * 2 }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

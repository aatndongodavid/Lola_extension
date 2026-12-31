// Graphique inversé : deux repères par axe suffisent pour convertir des pixels en valeurs.
export function calibrer({ x, y, logX = false, logY = false }) {
  const axe = ([a, b], log) => {
    if (a.p === b.p) throw new Error('Les deux repères d’un axe sont au même endroit.');
    if (a.v === b.v) throw new Error('Les deux repères d’un axe ont la même valeur.');
    if (log && (a.v <= 0 || b.v <= 0)) throw new Error('Une échelle logarithmique demande des repères supérieurs à zéro.');
    const f = log ? Math.log10 : (v) => v; const k = (f(b.v) - f(a.v)) / (b.p - a.p);
    return (p) => { const r = f(a.v) + (p - a.p) * k; return log ? 10 ** r : r; };
  };
  const fx = axe(x, logX); const fy = axe(y, logY); return (px, py) => [fx(px), fy(py)];
}
/** Arrondi à la précision réelle d'un clic (un pixel). */
export const arrondir = (v, pas) => +v.toFixed(Math.max(0, Math.min(10, -Math.floor(Math.log10(Math.abs(pas) || 1)))));

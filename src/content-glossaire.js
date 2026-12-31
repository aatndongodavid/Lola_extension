// Souligne les termes du glossaire sans modifier la page (CSS Custom Highlight API).
(() => {
  if (!('highlights' in CSS)) return;
  let termes = new Map(); let motif = null; let zones = []; let bulle; let obs; let attente;
  const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const style = new CSSStyleSheet(); style.replaceSync('::highlight(lola-glossaire){text-decoration:underline 2px #ff5000;text-decoration-skip-ink:none}');

  function parcourir() {
    zones = []; if (!motif || !document.body) { CSS.highlights.delete('lola-glossaire'); return; }
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.data.length > 1 && !n.parentElement?.closest('script,style,textarea,noscript,[contenteditable=""],[contenteditable=true],[data-lola]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    let vus = 0;
    while (w.nextNode() && vus++ < 30000 && zones.length < 3000) for (const m of w.currentNode.data.matchAll(motif)) { const r = new Range(); r.setStart(w.currentNode, m.index); r.setEnd(w.currentNode, m.index + m[0].length); zones.push({ r, t: termes.get(plat(m[0])) || termes.get(plat(m[0]).replace(/s$/, '')) }); }
    if (!document.adoptedStyleSheets.includes(style)) try { document.adoptedStyleSheets = [...document.adoptedStyleSheets, style]; } catch { if (!document.querySelector('style[data-lola]')) { const s = document.createElement('style'); s.dataset.lola = 'glossaire'; s.textContent = '::highlight(lola-glossaire){text-decoration:underline 2px #ff5000}'; document.head?.append(s); } } // Firefox
    CSS.highlights.set('lola-glossaire', new Highlight(...zones.map((z) => z.r)));
  }
  function montrer(ev) {
    const p = document.caretPositionFromPoint?.(ev.clientX, ev.clientY); const n = p?.offsetNode ?? document.caretRangeFromPoint?.(ev.clientX, ev.clientY)?.startContainer; const z = n && zones.find(({ r }) => r.startContainer === n && [...r.getClientRects()].some((b) => ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom));
    if (!z?.t) { bulle?.remove(); bulle = null; return; }
    if (bulle?.dataset.terme === z.t.terme) return; bulle?.remove(); const b = z.r.getBoundingClientRect(); bulle = document.createElement('div'); bulle.dataset.lola = 'glossaire'; bulle.dataset.terme = z.t.terme;
    bulle.style.cssText = `all:initial;position:fixed;z-index:2147483647;max-width:300px;left:${Math.max(8, Math.min(innerWidth - 316, b.left))}px;top:${b.bottom + 6}px;background:#2b1038;color:#fff;border-radius:8px;padding:8px 11px;font:14px/1.4 "Segoe UI",system-ui,sans-serif;box-shadow:0 4px 18px #0005;pointer-events:none`;
    bulle.textContent = [z.t.traduction, z.t.definition].filter(Boolean).join(' · '); document.documentElement.append(bulle);
  }
  const plusTard = () => { clearTimeout(attente); attente = setTimeout(parcourir, 800); };
  async function charger() {
    const { glossaire = [], glossaireActif = true } = await chrome.storage.local.get(['glossaire', 'glossaireActif']); termes = new Map(glossaire.map((t) => [plat(t.terme), t]));
    const mots = glossaire.map((t) => t.terme).sort((a, b) => b.length - a.length).slice(0, 1000).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
    motif = glossaireActif && mots.length ? new RegExp(`(?<![\\p{L}\\d])(?:${mots.join('|')})s?(?![\\p{L}\\d])`, 'giu') : null; obs?.disconnect(); document.removeEventListener('mousemove', montrer); bulle?.remove(); bulle = null; parcourir();
    if (motif) { obs = new MutationObserver((l) => { if (l.some((m) => !m.target.closest?.('[data-lola]') && [...m.addedNodes].some((n) => !n.dataset?.lola))) plusTard(); }); obs.observe(document.body, { childList: true, subtree: true }); document.addEventListener('mousemove', montrer, { passive: true }); }
  }
  chrome.storage.onChanged.addListener((c, zone) => { if (zone === 'local' && (c.glossaire || c.glossaireActif)) charger(); });
  charger();
})();

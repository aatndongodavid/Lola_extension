// Injecté à la demande. La dernière expression est renvoyée au panneau.
(() => {
  const MAX = 50000;
  const propre = (s) => (s || '').replace(/[\s\u200b\ufeff]+/g, (m) => (/[\u00a0\u202f]/.test(m) && m.length === 1 ? m : ' ')).trim();
  const IGNORE = 'script,style,noscript,template,svg,sup.reference,.mw-editsection,[hidden]';
  const texte = (n) => {
    let s = '';
    for (const e of n.childNodes) {
      if (e.nodeType === 3) s += e.data;
      else if (e.nodeType === 1 && !e.matches(IGNORE) && e.style?.display !== 'none') {
        if (e.matches('br')) s += ' ';
        else if (e.matches('input,textarea,select')) s += e.type === 'password' ? '' : ` ${e.value} `;
        else s += e.matches('p,div,li,tr,td') ? ` ${texte(e)} ` : texte(e);
      }
    }
    return s;
  };
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };

  const chemin = (el) => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.id && document.querySelectorAll(`#${CSS.escape(e.id)}`).length === 1) { parts.unshift(`#${CSS.escape(e.id)}`); break; }
      const memes = e.parentElement ? [...e.parentElement.children].filter((x) => x.localName === e.localName) : [];
      parts.unshift(e.localName + (memes.length > 1 ? `:nth-of-type(${memes.indexOf(e) + 1})` : ''));
    }
    return parts.join(' > ');
  };

  const titre = (el) => {
    const c = el.localName === 'table' && el.caption ? texte(el.caption) : '';
    if (propre(c)) return propre(c).slice(0, 200);
    const a = el.getAttribute('aria-label') || document.getElementById(el.getAttribute('aria-labelledby') || '')?.textContent;
    if (propre(a)) return propre(a).slice(0, 200);
    let der = '';
    for (const h of document.querySelectorAll('h1,h2,h3,h4,h5')) {
      if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) der = propre(texte(h)) || der; else break;
    }
    return der.slice(0, 200);
  };

  function lire(el) {
    const natif = el.localName === 'table';
    const rangs = natif ? [...el.rows] : [...el.querySelectorAll('[role="row"]')].filter((r) => r.closest('[role="grid"],[role="table"],[role="treegrid"]') === el);
    const grille = []; const tetes = []; const report = [];
    rangs.slice(0, MAX).forEach((r, y) => {
      const cel = natif ? [...r.cells] : [...r.querySelectorAll('[role="cell"],[role="gridcell"],[role="columnheader"],[role="rowheader"]')];
      const out = []; let x = 0;
      const reporter = () => { while (report[x]?.n > 0) { out[x] = report[x].t; report[x].n--; x++; } };
      for (const c of cel) {
        reporter();
        const t = propre(texte(c));
        const cs = Math.min(Number(natif ? c.colSpan : c.getAttribute('aria-colspan')) || 1, 200);
        const rs = natif ? (c.rowSpan === 0 ? MAX : c.rowSpan) : 1;
        for (let i = 0; i < cs && x < 1000; i++, x++) { out[x] = t; report[x] = { t, n: rs - 1 }; }
      }
      reporter();
      for (let i = x; i < report.length; i++) if (report[i]?.n > 0) { out[i] = report[i].t; report[i].n--; }
      grille.push(Array.from(out, (v) => v ?? ''));
      tetes.push(cel.length > 0 && (natif ? r.parentElement.localName === 'thead' || cel.every((c) => c.localName === 'th') : cel.every((c) => c.getAttribute('role') === 'columnheader')));
    });
    const larg = Math.max(0, ...grille.map((l) => l.length));
    const pleines = grille.map((l) => [...l, ...Array(larg - l.length).fill('')]);
    let nt = 0;
    while (nt < tetes.length - 1 && tetes[nt] && nt < 5) nt++;
    const detectee = nt > 0;
    const haut = pleines.slice(0, nt || 1);
    const entetes = Array.from({ length: larg }, (_, c) => [...new Set(haut.map((l) => l[c]).filter(Boolean))].join(' / '));
    const lignes = pleines.slice(nt || 1).filter((l) => l.some(Boolean));
    return { entetes, lignes, detectee, tronque: rangs.length > MAX };
  }

  /** Vieux sites : le tableau sert à placer des blocs, pas à présenter des données. */
  const miseEnPage = (t) => {
    if (/^(presentation|none)$/.test(t.getAttribute('role') || '')) return true;
    if (t.closest('nav,[role=navigation],.navbox')) return true; // bandeaux de liens
    if (t.localName !== 'table' || t.caption || t.tHead || t.querySelector('th')) return false;
    const c = [...t.rows].slice(0, 60).flatMap((r) => [...r.cells]).filter((x) => x.textContent.trim());
    return c.filter((x) => x.querySelector('h1,h2,h3,h4,h5,h6,ul,ol,form,p + p,iframe,video') || x.textContent.trim().length > 150).length >= Math.max(1, c.length * 0.3);
  };
  const racines = [...document.querySelectorAll('table,[role="grid"],[role="table"],[role="treegrid"]')]
    .filter((t) => (t.localName === 'table' || !t.querySelector('table')) && !t.querySelector('table table') && !(t.localName === 'table' && t.querySelector('table')) && visible(t) && !miseEnPage(t));
  const tableaux = racines.map((el) => ({ ...lire(el), titreTableau: titre(el), selecteur: chemin(el) }))
    .filter((t) => t.entetes.length > 1 && t.lignes.length > 0);

  // ----- Métadonnées de la source -----
  const meta = (...noms) => { for (const n of noms) { const v = document.querySelector(`meta[name="${n}" i],meta[property="${n}" i]`)?.content?.trim(); if (v) return v; } return ''; };
  const tous = (n) => [...document.querySelectorAll(`meta[name="${n}" i]`)].map((m) => m.content.trim()).filter(Boolean);
  let ldAut = []; let ldDate = '';
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const j = JSON.parse(s.textContent);
      for (const o of [j].flat().flatMap((k) => (k && k['@graph'] ? k['@graph'] : [k]))) {
        if (!o || typeof o !== 'object') continue;
        if (!/Article|WebPage|Dataset|Report|BlogPosting|VideoObject|ScholarlyArticle/.test(String(o['@type']))) continue;
        ldDate ||= String(o.datePublished || o.uploadDate || '');
        if (!ldAut.length && o.author) ldAut = [o.author].flat().map((a) => (typeof a === 'string' ? a : a?.name ? (/Organi[sz]ation/.test(String(a['@type'])) ? `=${a.name}` : String(a.name)) : '')).filter(Boolean);
      }
    } catch { /* JSON-LD invalide : on l'ignore */ }
  }
  let aut = tous('citation_author');
  if (!aut.length) aut = ldAut;
  if (!aut.length) aut = [meta('author', 'dc.creator', 'dcterms.creator')].filter(Boolean);
  aut = aut.map((a) => a.replace(/;/g, ' ')).filter((a) => !/^=?https?:/i.test(a));
  const doi = /10\.\d{4,9}\/[^\s"<>]+/.exec(meta('citation_doi', 'dc.identifier', 'prism.doi') || (/(^|\.)doi\.org$/.test(location.hostname) ? decodeURIComponent(location.pathname) : ''))?.[0] || '';
  const p1 = meta('citation_firstpage'); const p2 = meta('citation_lastpage');
  return {
    url: location.href, pdf: document.contentType === 'application/pdf', tableaux,
    video: [...document.querySelectorAll('video')].some((v) => visible(v) && v.getBoundingClientRect().width >= 200),
    meta: {
      titre: meta('citation_title', 'og:title', 'dc.title') || propre(document.title), auteurs: aut.join('; '),
      site: meta('og:site_name', 'citation_publisher', 'application-name') || location.hostname.replace(/^www\./, ''),
      publie: (meta('citation_publication_date', 'citation_date', 'article:published_time', 'dc.date', 'dcterms.date', 'date') || ldDate).slice(0, 10).replace(/\//g, '-'),
      doi, revue: meta('citation_journal_title'), volume: meta('citation_volume'), numero: meta('citation_issue'), pages: p1 && p2 ? `${p1}-${p2}` : p1,
    },
  };
})();

// Copie témoin : le contenu lisible de la page, sans script, sans image distante et sans saisie de formulaire.
(() => {
  const MAX = 3e6;
  const c = document.documentElement.cloneNode(true);
  c.querySelectorAll('script,noscript,iframe,frame,object,embed,link,style,meta,base,template,video,audio,canvas,source,[data-lola]').forEach((e) => e.remove());
  c.querySelectorAll('input,textarea,select').forEach((e) => { const s = document.createElement('span'); s.textContent = e.localName === 'select' || e.type === 'submit' ? '' : '[champ]'; e.replaceWith(s); });
  c.querySelectorAll('img,picture').forEach((e) => { const s = document.createElement('span'); const alt = e.getAttribute('alt') || e.querySelector?.('img')?.alt; s.textContent = alt ? `[image : ${alt}]` : ''; e.replaceWith(s); });
  for (const e of c.querySelectorAll('*')) for (const a of [...e.attributes]) if (/^on|^(src|srcset|srcdoc|action|formaction|ping|background|poster|data-)/i.test(a.name) || (/^(href|xlink:href)$/i.test(a.name) && !/^(https?:|#|\/|\.)/i.test(a.value))) e.removeAttribute(a.name);
  let css = '';
  for (const f of document.styleSheets) { try { for (const r of f.cssRules) { if (css.length > 6e5) break; if (!/^@(import|font-face)/.test(r.cssText)) css += `${r.cssText}\n`; } } catch { /* feuille d'un autre site */ } }
  css = css.replace(/url\([^)]*\)/gi, 'none').replace(/<\/style/gi, '');
  const corps = c.outerHTML.length > MAX ? `<html><body><pre>${document.body.innerText.slice(0, MAX).replace(/[&<]/g, (x) => ({ '&': '&amp;', '<': '&lt;' }[x]))}</pre></body></html>` : c.outerHTML;
  const tete = `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${document.title.replace(/[&<]/g, ' ')}</title><style>${css}</style></head>`;
  return { html: `<!doctype html>${corps.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, '').replace(/<html\b[^>]*>/i, (m) => m + tete)}`, texte: (document.body?.innerText || '').slice(0, 5e5), url: location.href };
})();

// Repère les vidéos au moment où leur lecture démarre.
(() => {
  const vues = new WeakMap();
  const envoyer = async (m) => { try { return await chrome.runtime.sendMessage(m); } catch { return {}; } }; // extension rechargée

  async function reperer(ev) {
    const v = ev.target;
    if (!(v instanceof HTMLVideoElement)) return;
    const url = v.currentSrc || v.src;
    const drm = ev.type === 'encrypted' || !!v.mediaKeys;
    if (vues.get(v) === `${url}|${drm}`) return;
    vues.set(v, `${url}|${drm}`);
    const r = await envoyer({ type: 'video-lue', url, drm, duree: Number.isFinite(v.duration) ? v.duration : 0, largeur: v.videoWidth, hauteur: v.videoHeight });
    // Pas de pastille sur les petites boucles décoratives.
    if (r?.pastille && !(v.muted && v.loop) && v.getBoundingClientRect().width >= 200) pastille(url, r.lien);
  }
  document.addEventListener('playing', reperer, true);
  document.addEventListener('encrypted', reperer, true);

  let hote; let suivi; // suivi : le bouton qui affiche l'avancement
  const ETAPES = { attente: () => 'En attente : Python est déjà en cours d’installation…', python: () => 'Installation de Python (une seule fois)…', bibliotheque: () => 'Installation de la bibliothèque (une seule fois)…', video: (m) => (m.pct ? `Téléchargement : ${m.pct} %` : 'Lecture de la page de la vidéo…') };
  chrome.runtime.onMessage.addListener((m) => {
    if (m.type !== 'progres-video' || m.lien !== suivi?.lien) return;
    suivi.x.textContent = m.erreur || (m.ok ? 'Vidéo enregistrée dans Téléchargements' : ETAPES[m.etape]?.(m) || 'Préparation…');
    if (m.erreur || m.ok) { const h = suivi.hote; suivi = null; setTimeout(() => h.remove(), 8000); }
  });
  function pastille(url, lien) {
    if (suivi) return; // un téléchargement est en cours : on garde son avancement
    hote?.remove();
    hote = document.createElement('div');
    hote.dataset.lola = 'pastille';
    hote.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647';
    const s = hote.attachShadow({ mode: 'closed' });
    const css = `div{display:flex;align-items:center;gap:4px;background:#2b1038;color:#fff;border-radius:8px;padding:4px;box-shadow:0 4px 18px #0005;font:14px/1.2 Inter,"Segoe UI",system-ui,sans-serif}
      button{font:inherit;color:inherit;background:none;border:0;border-radius:6px;padding:9px 12px;cursor:pointer}
      button:hover{background:#ffffff1f}button:focus-visible{outline:2px solid #fff;outline-offset:-2px}
      .p{background:#ff5000;color:#2b1038;font-weight:700}.p:hover{background:#ff8547}button:disabled{cursor:default}`;
    try { const f = new CSSStyleSheet(); f.replaceSync(css); s.adoptedStyleSheets = [f]; } catch { // Firefox
      const f = document.createElement('style'); f.textContent = css; s.append(f);
    }
    const boite = document.createElement('div');
    if (lien) { const q = document.createElement('span'); q.textContent = 'Vidéo détectée.'; q.style.cssText = 'padding:0 4px 0 10px'; boite.append(q); }
    boite.setAttribute('role', 'status');
    const b = (t, c, f) => { const x = document.createElement('button'); x.textContent = t; x.className = c; x.addEventListener('click', (e) => { if (e.isTrusted) f(x); }); boite.append(x); return x; };
    b(lien ? 'La télécharger ?' : 'Télécharger la vidéo', 'p', async (x) => {
      if (lien) {
        x.disabled = true; x.textContent = 'Préparation…'; suivi = { lien, x, hote };
        const r = await envoyer({ type: 'telecharger-lien', lien }); if (!r?.ok) { suivi = null; x.textContent = r?.erreur || 'Échec : recharge la page'; }
        return;
      }
      x.disabled = true; x.textContent = 'Lancement…';
      const r = await envoyer({ type: 'telecharger', url });
      x.textContent = r?.erreur || (r?.ok ? 'Téléchargement lancé' : 'Échec : recharge la page');
      setTimeout(() => hote?.remove(), 3500);
    });
    b('Masquer', '', () => hote.remove());
    b('Ne plus afficher', '', () => { envoyer({ type: 'sans-pastille' }); hote.remove(); });
    s.append(boite);
    document.documentElement.append(hote);
  }
})();

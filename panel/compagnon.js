const $ = (id) => document.getElementById(id);
$('commande').textContent = `.\\installer.cmd ${chrome.runtime.id}`;
$('verifier').addEventListener('click', () => {
  $('resultat').textContent = 'Vérification…';
  const port = chrome.runtime.connectNative('org.gemula.lola'); let ok = false;
  port.onMessage.addListener((m) => { ok = !!m.ok; $('resultat').textContent = ok ? 'Le compagnon est prêt. Retourne sur la vidéo et clique sur « La télécharger ? ».' : 'Réponse inattendue du compagnon.'; port.disconnect(); });
  port.onDisconnect.addListener((p) => { const raison = chrome.runtime.lastError?.message || p?.error?.message || ''; if (!ok) $('resultat').textContent = /forbidden|denied/i.test(raison) ? 'Le compagnon est installé, mais pour un autre dossier de Lola. Utilise la commande ci-dessous.' : 'Compagnon introuvable. Refais les étapes 1 à 3.'; });
  port.postMessage({ action: 'etat' });
});

// Règles : seuls les fichiers en accès direct, hors YouTube et hors DRM, sont téléchargeables.
export const estYoutube = (u) => { try { return /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|googlevideo\.com)$/.test(new URL(u).hostname); } catch { return false; } };
export function statutVideo({ url, pages = [], drm }) {
  if ([url, ...pages].some(estYoutube)) return 'youtube';
  if (drm) return 'drm';
  if (!/^https?:/.test(url || '') || /\.(m3u8|mpd)(?:$|[?#])/i.test(url)) return 'flux';
  return 'direct';
}
export function nomFichier(titre, url, mime = '') {
  let ext = '';
  try { ext = /\.(mp4|webm|ogv|mov|m4v|mkv)$/i.exec(new URL(url).pathname)?.[1]?.toLowerCase() || ''; } catch { /* url invalide */ }
  ext ||= { 'video/webm': 'webm', 'video/ogg': 'ogv', 'video/quicktime': 'mov' }[mime.split(';')[0]] || 'mp4';
  // eslint-disable-next-line no-control-regex
  const base = String(titre || '').replace(/[\\/:*?"<>|~\u0000-\u001f\u200e\u200f\u202a-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100).replace(/^[.\s]+|[.\s]+$/g, '');
  return `${base || 'video'}.${ext}`;
}

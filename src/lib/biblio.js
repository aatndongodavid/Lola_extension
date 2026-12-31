// Vers Zotero, Mendeley ou EndNote : format RIS.
import { lireDate } from './provenance.js';
import { uneLigne } from './texte.js';
export function versRis(p) {
  const d = lireDate(p.publie); const deux = (n) => (n ? String(n).padStart(2, '0') : ''); const [sp, ep] = String(p.pages || '').split(/[-–]+/);
  const auteurs = String(p.auteurs || '').split(';').map((a) => a.trim().replace(/^=/, '')).filter(Boolean);
  return [['TY', p.revue ? 'JOUR' : p.type === 'video' ? 'VIDEO' : 'ELEC'], ...auteurs.map((a) => ['AU', a]), ['TI', p.titre || 'Sans titre'], ['T2', p.revue || p.site], ['PY', d?.annee], ['DA', d ? `${d.annee}/${deux(d.mois)}/${deux(d.jour)}` : ''],
    ['VL', p.volume], ['IS', p.numero], ['SP', sp], ['EP', ep], ['DO', p.doi], ['UR', /^https?:/.test(p.url) ? p.url : ''], ['Y2', String(p.consulte || '').slice(0, 10).replace(/-/g, '/')], ['N1', p.titreTableau ? `Tableau : ${p.titreTableau}` : '']]
    .filter(([, v]) => v).map(([k, v]) => `${k}  - ${uneLigne(v)}\r\n`).join('') + 'ER  - \r\n';
}

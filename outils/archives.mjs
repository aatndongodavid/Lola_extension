// Crée dist/lola.zip et dist/lola-firefox.zip : node outils/archives.mjs
import { execFileSync } from 'node:child_process'; import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { zipSync } from '../vendor/fflate.js';
const racine = fileURLToPath(new URL('..', import.meta.url)); const dist = join(racine, 'dist'); mkdirSync(dist, { recursive: true });
const HORS = new Set(['dist', '.gitignore', 'node_modules', '.git', '.claude', 'package-lock.json']);
function lire(d, base, f = {}) { for (const e of readdirSync(d, { withFileTypes: true })) { if (HORS.has(e.name)) continue; const c = join(d, e.name); if (e.isDirectory()) lire(c, `${base}/${e.name}`, f); else f[`${base}/${e.name}`] = new Uint8Array(readFileSync(c)); } return f; }
const ecrire = (nom, d) => { const f = lire(d, nom); writeFileSync(join(dist, `${nom}.zip`), zipSync(f, { level: 6 })); console.log(`${nom}.zip : ${Object.keys(f).length} fichiers`); };
ecrire('lola', racine);
const t = mkdtempSync(join(tmpdir(), 'lola-')); execFileSync(process.execPath, [join(racine, 'outils/firefox.mjs'), join(t, 'ff')]); ecrire('lola-firefox', join(t, 'ff')); rmSync(t, { recursive: true, force: true });

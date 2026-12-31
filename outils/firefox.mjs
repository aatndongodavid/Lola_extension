// Crée la version Firefox : node outils/firefox.mjs [dossier]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const racine = fileURLToPath(new URL('..', import.meta.url));
const sortie = process.argv[2] || `${racine}../lola-firefox`;
rmSync(sortie, { recursive: true, force: true }); mkdirSync(sortie);
for (const f of ['src', 'panel', 'vendor', 'icons', 'compagnon', 'LICENSE', 'README.md', 'CONFIDENTIALITE.md']) cpSync(racine + f, `${sortie}/${f}`, { recursive: true });
const m = JSON.parse(readFileSync(`${racine}manifest.json`, 'utf8'));
delete m.minimum_chrome_version; delete m.side_panel;
m.permissions = m.permissions.filter((p) => p !== 'sidePanel');
delete m.content_security_policy.sandbox;
m.background = { scripts: ['src/background.js'], type: 'module' };
m.sidebar_action = { default_title: 'Lola', default_panel: 'panel/panel.html', default_icon: m.action.default_icon, open_at_install: true };
m.browser_specific_settings = { gecko: { id: 'lola@gemula.org', strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } } };
writeFileSync(`${sortie}/manifest.json`, JSON.stringify(m, null, 2));

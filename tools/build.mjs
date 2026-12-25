// Prépare dist/ : seulement les fichiers utiles au site, sans les tests ni les bancs d'essai.
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), dist = `${root}dist/`;
rmSync(dist, { recursive: true, force: true });
for (const f of ['index.html', 'style.css', 'LICENSE', 'src', 'polices', 'icones']) cpSync(root + f, dist + f, { recursive: true });
console.log('dist/ prêt');

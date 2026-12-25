# Chute libre

Un trou noir en rotation calculé avec les équations d'Einstein, et une IA qui retrouve les lois cachées dans ses mesures. Tout tourne dans le navigateur, sans bibliothèque.

En ligne : https://chute-libre.pages.dev

## Lancer

```sh
npm start          # puis http://localhost:8080
npm test           # 12 vérifications
npm run bench      # précision du trou noir, puis 16 lois à retrouver
python3 bench/forme.py   # contrôle strict des formules trouvées (numpy, scipy)
```

`npm start` utilise `python3 -m http.server`. Il faut un serveur : ouvrir `index.html` d'un double-clic ne suffit pas, car le navigateur bloque alors les modules.

`npm run deploy` prépare `dist/` puis publie le site sur Cloudflare.

Il faut Node 22 pour les tests, et un navigateur avec WebGL 2 pour l'image.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `src/kerr.js` | Métrique de Kerr–Schild, géodésiques, repères, ombre de Bardeen, flux du disque |
| `src/rendu.js` | Le même calcul en GLSL, un rayon par pixel, puis halo et exposition |
| `src/couleur.js` | Température → couleur (Planck et courbes de l'œil) |
| `src/loi.js` | La recherche de formules : arbres, évolution, ajustement, choix |
| `src/donnees.js` | Les expériences menées dans le trou noir |
| `src/ouvrier.js` | La recherche dans son propre fil |
| `src/voir.js`, `src/trouver.js` | Les deux écrans |

## Essayer dans la console

```js
chute.voir.S.a = 0.5        // état de la vue (rotation, distance, angles…)
```

```js
import { Search, text } from './src/loi.js';
const x = [1, 2, 3, 4, 5, 6], y = x.map((v) => v * v + 1);
const S = new Search([x], y).run(2000);
text(S.best().n, ['x']);    // x^2 + 1
```

## Ajouter une expérience

Dans `src/donnees.js`, ajoute une entrée à `SETS` :

```js
ressort: { precision: 1e-2, label: 'Ressort', from: 'terre', x: ['m'], y: 'T', units: 'm en kg, T en secondes',
  ask: 'Combien dure une oscillation, selon la masse m ?', law: 'T = 2π√(m/k)', make: () => [[0.1, 0.44], [0.2, 0.63] /* … */] },
```

## Limites

- Le trou noir est simulé : ses mesures vérifient le calcul, pas la nature.
- La température du disque est un réglage visuel et ses volutes sont décoratives.
- L'addition des vitesses d'Einstein n'est retrouvée qu'une fois sur dix.
- Pas encore testé sur une série de vrais téléphones.

Code sous licence MIT. Polices sous licence OFL, dans `polices/`.

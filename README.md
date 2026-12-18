# ChessCoach

Application web locale pour jouer contre Stockfish, explorer des variantes et analyser ses parties.

État : **phase 2** (partie contre Stockfish, niveaux, pendule, modes normal et entraînement).

## Lancer

Prérequis : Node 24.15 ou plus récent. Les commandes `npm run` trouvent seules la version
installée par fnm (`.node-version`), même si le terminal utilise un Node plus ancien.

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # site statique dans dist/
```

## Régler les niveaux

Tout est dans `src/config/levels.ts` : nom, Elo affiché, force et budget de recherche.

## Structure

- `src/config/` : niveaux et cadences
- `src/domain/` : règles, arbre de coups, pendule et résultats, en TypeScript pur
- `src/engine/` : pilote UCI, Web Worker et robot
- `src/stores/` : état Zustand (`boardStore` pour l'arbre affiché, `gameStore` pour la partie)
- `src/ui/` : composants React
- `src/i18n/` : textes de l'interface
- `scripts/` : lanceur Node et copie du moteur dans `public/engine/`

## Licence

GPL-3.0-or-later, car le projet utilise chessground et chessops (GPL-3.0-or-later).
Stockfish (paquet npm `stockfish`) est sous GPL-3.0 ; sa licence est copiée avec le moteur
dans `engine/Copying.txt`. Distribuer l'application ou la mettre en ligne impose de fournir
ses sources sous la même licence.

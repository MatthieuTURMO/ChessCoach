# ChessCoach

Application web locale pour jouer aux échecs, explorer des variantes et analyser ses parties.

État : **phase 1** (échiquier, règles, arbre de coups avec variantes, navigation).

## Lancer

Prérequis : Node 24.15 ou plus récent. Les commandes `npm run` trouvent seules la version
installée par fnm (`.node-version`), même si le terminal utilise un Node plus ancien.

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # site statique dans dist/
```

## Structure

- `src/domain/` : règles et arbre de coups, en TypeScript pur
- `src/stores/` : état Zustand
- `src/ui/` : composants React
- `src/i18n/` : textes de l'interface

## Licence

GPL-3.0-or-later, car le projet utilise chessground et chessops (GPL-3.0-or-later).

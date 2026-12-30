# ChessCoach : passation

État au 30 décembre 2026, après la phase 10 sur 11 (branche `feature/phase10`).

Ce document dit où en est le projet et ce qu'il reste à faire. Le fonctionnement pour l'utilisateur est dans `README.md`, l'architecture et les conventions dans `CLAUDE.md`.

## 1. Le projet en bref

Application web 100 % locale, sans serveur ni abonnement, pour un joueur amateur francophone : jouer contre Stockfish, analyser ses parties Chess.com terminées, explorer des variantes et surtout progresser.

**Façon de travailler demandée par l'utilisateur**
- Échanger en français.
- Avancer une phase à la fois, avec son accord avant chaque nouvelle phase.
- Faire un commit à la fin de chaque phase, après avoir vérifié que l'application tourne.

**Limites fixées par l'utilisateur**
- Aucune donnée ne part vers un tiers, sauf l'API publique de Chess.com, l'export Lichess qu'il déclenche lui-même et un LLM s'il l'active. Les statistiques de maîtres Lichess, facultatives dans son cahier des charges, sont désactivées par défaut.
- La clé du LLM est stockée localement et n'est jamais envoyée ailleurs qu'au service choisi.
- Seules les parties terminées sont analysées, jamais une partie en cours.

## 2. État actuel

- 268 tests unitaires passent et la compilation passe. Les scénarios navigateur des phases 2 à 7 et des sons datent de la fin de la phase 7 ; ils n'ont pas été relancés depuis.
- Phase 8 contrôlée dans Chromium sur la version compilée, avec un vrai Stockfish et des réponses Chess.com et Lichess simulées.
- Branche `main`, publiée sur un dépôt GitHub public. Chaque push sur `main` déploie le site sur GitHub Pages (`.github/workflows/deploy.yml`, voir `README.md`).
- Les sons de `public/sounds/` sont bien ceux de Lichess, confirmé par l'utilisateur : `public/sounds/README.md` est exact.

## 3. Ce qui a été fait

La liste exacte des fichiers d'une étape s'obtient avec `git show --stat <commit>`.

| Étape | Commit | Résultat | Principaux fichiers créés |
|---|---|---|---|
| Phase 1 | `5501b3d` | Échiquier, règles, arbre de coups, navigation | `src/domain/chess/position.ts`, `src/domain/tree/`, `src/stores/boardStore.ts`, `src/ui/board/Board.tsx`, `src/i18n/` |
| Lanceur | `c19884a` | `npm run` utilise Node 24 même si le terminal a Node 10 | `scripts/run.cjs` |
| Phase 2 | `c22ef2c` | Partie contre Stockfish, 10 niveaux, pendule, modes normal et entraînement | `src/engine/`, `src/domain/clock/`, `src/stores/gameStore.ts`, `src/config/levels.ts`, `scripts/copy-engine.cjs` |
| Phase 3 | `377847b` | Barre d'évaluation, classification, flèches, cache | `src/analysis/`, `src/db/`, `src/stores/analysisStore.ts`, `src/config/{analysis,classification}.ts` |
| Phase 4 | `2f62ad6` | Éditeur de variantes, construction de position, PGN, sauvegarde automatique | `src/domain/pgn/`, `src/domain/chess/setup.ts`, `src/stores/library.ts`, `src/ui/panels/{MoveTools,ImportPanel,SavedGames}.tsx`, `src/ui/screens/SetupScreen.tsx` |
| Phase 5 | `8d257a8` | Explications en français, aperçu des suites, indices | `src/explain/`, `src/i18n/explain.fr.ts`, `src/stores/previewStore.ts`, `src/ui/panels/Hint.tsx` |
| Phase 6 | `d9a20a1` | Import Chess.com, rapport, moments décisifs, gestion du temps | `src/chesscom/`, `src/report/`, `src/stores/{chesscomStore,reportStore}.ts`, `src/ui/screens/ChesscomScreen.tsx`, `src/ui/panels/ReportPanel.tsx` |
| Sons | `00ca9af`, `118002f` | Sons des coups et bouton pour les couper | `src/audio/`, `src/stores/soundStore.ts`, `src/ui/useMoveSounds.ts`, `public/sounds/` |
| Phase 7 | `e052295` | Reconnaissance des ouvertures, noms français, 33 fiches, statistiques de maîtres | `src/openings/`, `src/stores/openingStore.ts`, `src/ui/panels/OpeningPanel.tsx`, `src/ui/board/OpeningLine.tsx`, `src/ui/useOpening.ts` |
| Hors phases | PR 1 à 4 | Variante en cause d'un coup, pastilles de verdict, flèches au clic droit, pièces prises et avantage matériel | `src/explain/demo.ts`, `src/config/drawing.ts`, `src/ui/board/knightArrows.ts` |
| Phase 8 | branche `feature/phase8` | Courbe d'évaluation, analyse proposée en fin de partie, « Rejouer à partir d'ici », analyse par lot, export Lichess | `src/lichess/`, `src/config/lichess.ts`, `src/ui/panels/{EvalChart,ReportOffer,BatchAnalysis,LichessExport}.tsx` |
| Phase 9 | branche `feature/phase9` | Réglages mémorisés, thèmes d'échiquier et de pièces, historique filtrable, coup au clavier et contrastes | `src/stores/settingsStore.ts`, `src/config/{appearance,history}.ts`, `src/db/history.ts`, `src/ui/appearance.ts`, `src/ui/screens/{SettingsDialog,HistoryScreen}.tsx`, `src/ui/panels/MoveInput.tsx`, `public/pieces/` |
| Phase 10 | branche `feature/phase10` | Page « Ma progression » et exercices tirés des gaffes | `src/progress/`, `src/config/progress.ts`, `src/stores/{progressStore,exerciseStore}.ts`, `src/ui/screens/ProgressScreen.tsx`, `src/ui/panels/{AccuracyChart,ExercisePanel}.tsx` |

Fichiers modifiés à presque toutes les étapes : `src/ui/screens/BoardScreen.tsx`, `src/i18n/fr.ts`, `src/db/database.ts` et `README.md`.

## 4. Décisions techniques

| Décision | Raison |
|---|---|
| `chessops` au lieu de `chess.js` | Approuvé par l'utilisateur. Même famille que chessground. |
| Stockfish 19 « lite », un seul fil d'exécution | Pas d'en-têtes COOP/COEP à configurer. Le mode multi-thread optionnel n'est pas fait. |
| Moteurs séparés pour le robot, l'analyse en direct et les rapports | L'analyse ne modifie pas la force du robot. |
| Arbre immuable, avec `origin: 'game' \| 'user'` distinct de la ligne principale | Promouvoir une variante n'efface pas ce qui a réellement été joué. |
| Classification par perte de probabilité de gain (formule de Lichess) | Demandé. Seuils : imprécision 5, erreur 10, gaffe 15 points. |
| Rapport à la même profondeur que le retour par coup (16, ou 4 s) | Les verdicts concordent. 81 positions ont pris environ 20 s avec 4 moteurs. |
| Rapports sur un quart des cœurs, quatre moteurs au plus | L'ordinateur reste utilisable. |
| Une explication n'affirme que ce que le moteur ou l'échiquier confirme | La relecture de vraies analyses avait révélé des affirmations fausses. Sinon, l'application dit qu'elle ne sait pas. |
| Appel direct de l'API Chess.com | CORS l'autorise. Elle répond 403 aux navigateurs automatisés sans fenêtre, d'où des réponses simulées dans les tests. |
| Copie de secours dans `localStorage` à la fermeture | Une écriture IndexedDB peut être interrompue. |
| Ouvertures reconnues par position | Les transpositions sont gérées. La base se construit en moins de 200 ms, par tranches. |
| Noms d'ouverture stockés en anglais, traduits à l'affichage | La base et les fiches gardent des identifiants stables. |
| Nom de l'ouverture seul pendant une partie officielle | Les suites théoriques et les fiches seraient une aide. |
| Statistiques de maîtres seulement | La base des parties d'amateurs de Lichess répond 401 sans compte. |
| Courbe pilotée par un curseur natif invisible | Le clic, le glissement, le clavier et l'annonce vocale viennent du navigateur. |
| Lot : les plus récentes sans rapport, selon les filtres | Un second clic continue plus loin au lieu de ne rien faire. |
| Export Lichess par l'API d'abord | Vérifié le 30 décembre 2026 avec une requête vide, qui ne publie rien : `/api/import` autorise tous les sites (CORS) et attend le champ `pgn`. |
| Licence GPL-3.0-or-later | Imposée par chessground et chessops. Stockfish est aussi sous GPL-3.0. |

## 5. Ce qu'il reste à faire

Les exigences viennent du cahier des charges. Les lignes « Point de départ » et « Piste » sont des suggestions.

### Phase 9 : persistance, historique, thèmes et finitions

Faite, sur la branche `feature/phase9`.

- [x] Réglages mémorisés (`src/stores/settingsStore.ts`), fenêtre « Réglages » (`src/ui/screens/SettingsDialog.tsx`).
- [x] Cinq échiquiers et quatre jeux de pièces (`src/config/appearance.ts`, licences dans `public/pieces/README.md`), coordonnées masquables.
- [x] Historique avec recherche et filtres (`src/ui/screens/HistoryScreen.tsx`, `src/db/history.ts`).
- [x] Accessibilité : coup au clavier (`src/ui/panels/MoveInput.tsx`), onglets, focus au changement d'écran, contrastes vérifiés par les tests.
- Pas fait : recherche par ouverture dans l'historique, description de l'échiquier pour les lecteurs d'écran.
- Piste : proposer un export et un import de toutes les données, car vider les données du navigateur efface tout. Ce n'est pas demandé dans le cahier des charges.

### Phase 10 : « Ma progression » et exercices (faite)

- Tout est fait : précision dans le temps, erreurs par thème, erreurs récurrentes, ouvertures, exercices.
- Fichiers : `src/progress/progress.ts`, `src/stores/{progressStore,exerciseStore}.ts`, `src/ui/screens/ProgressScreen.tsx`, `src/ui/panels/{AccuracyChart,ExercisePanel}.tsx`, `src/config/progress.ts`.
- Camp, cadence et ouverture sont retrouvés à la lecture dans `games`, `chesscomGames` et `chesscomOpenings` : la version de la base n'a pas changé.
- `MoveReport.tactic` est nouveau. Les anciens rapports sont complétés à l'ouverture de la page, d'après les évaluations en cache.
- Un exercice accepte tout coup que `classifyMove` ne juge pas fautif.
- Non fait, car non demandé : mémoriser les exercices réussis, filtrer la page par cadence.

### Phase 11 (facultative) : explications enrichies par un LLM

- [ ] Nouvelle implémentation de `ExplanationProvider` (`src/explain/types.ts`), passée à `useExplanation`.
- [ ] Lui fournir la position, le coup joué, le meilleur coup, la suite du moteur et les motifs détectés.
- [ ] Désactivée par défaut, clé saisie par l'utilisateur et stockée localement.
- [ ] Retour automatique à l'explication locale en cas d'erreur ou d'absence de réseau.
- À décider avec l'utilisateur : le fournisseur et le modèle.
- À vérifier : l'appel direct depuis un navigateur et le coût par partie.

## 6. Limites connues

- « Hors théorie » veut dire hors de la base, qui ne contient que les lignes nommées.
- Les suites de coups des pièges ont été contrôlées par Stockfish, mais les conseils généraux des fiches n'ont pas été relus par un joueur fort.
- Quelques variantes très rares gardent un nom en partie anglais.
- Environ une faute sur cinq n'a pas de raison simple détectée : l'application le dit et montre les deux suites. Mesuré en phase 5 sur 1 763 coups.
- La précision suit la formule de Lichess et diffère de celle de Chess.com.
- L'analyse ne voit pas les nulles par répétition.
- Un import Lichess réel n'a pas encore été essayé. Le formulaire de secours n'a été testé qu'avec une page simulée : Lichess place cette page derrière une protection contre les robots, et peut aussi refuser un formulaire venu d'un autre site. D'où le bouton de copie, toujours proposé ensuite.
- La file d'analyse, lot compris, est perdue si la page est fermée.
- En entraînement, la fin de partie dépend de la branche affichée : l'analyse complète n'y est pas proposée.
- L'interface n'existe qu'en français ; `src/i18n/index.ts` indique comment ajouter une langue.

## 7. Vérifier le projet

`npm test` et `npm run build` suffisent pour les tests unitaires, le typage et la compilation.

Les scénarios navigateur (Playwright avec Edge) **ne sont pas dans le projet**. Ils sont dans un dossier temporaire qui peut être vidé à tout moment :

`C:\Users\matth\AppData\Local\Temp\claude\s\339050205558\scratchpad\e2e`

- `bash all.sh <racine du projet> 7` lance les tests, la compilation et tous les scénarios.
- `phase2.mjs` à `phase7.mjs` couvrent chaque phase et `phase0.mjs` les sons. Ce dernier doit tourner seul, car il dépend de délais.
- La variante « dev » de `phase7.mjs` utilise le serveur déjà ouvert sur le port 5173, car Vite refuse un second serveur de développement pour le même projet.

Piste : les déplacer dans le projet avant la phase 8, par exemple dans `tests/e2e/`. Cela ajouterait une dépendance de développement, donc à valider avec l'utilisateur.

## 8. Prochaine action

1. Faire un essai réel de l'export Lichess avec une partie choisie par l'utilisateur : l'envoi la
   publie, donc avec son accord.
2. Demander à l'utilisateur s'il veut la phase 11, facultative.

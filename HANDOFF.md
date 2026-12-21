# ChessCoach : passation

État au 18 décembre 2026, après la phase 7 sur 11 (dernier commit de code : `e052295`).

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

- 189 tests unitaires passent, la compilation passe, et les scénarios navigateur des phases 2 à 7 et des sons passent sur la version compilée (dernier passage complet en fin de phase 7).
- Branche `main`, aucun dépôt distant.

**Fichiers non enregistrés dans git**

| Fichier | Situation |
|---|---|
| `public/sounds/{move,capture,check,promotion}.mp3` | Remplacés par l'utilisateur, origine inconnue. Ne pas les écraser ni les enregistrer sans son accord. |
| `CLAUDE.md`, `HANDOFF.md` | Créés après la phase 7, en attente de son accord pour le commit. |

`public/sounds/README.md` attribue encore ces quatre sons à Lichess (AGPL), ce qui n'est plus exact. À corriger une fois leur origine connue, et en tout cas avant de distribuer le projet.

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
| Licence GPL-3.0-or-later | Imposée par chessground et chessops. Stockfish est aussi sous GPL-3.0. |

## 5. Ce qu'il reste à faire

Les exigences viennent du cahier des charges. Les lignes « Point de départ » et « Piste » sont des suggestions.

### Phase 8 : rapport complet, analyse par lot, export Lichess

**Rapport**
- [ ] Courbe d'évaluation cliquable : un clic affiche la position.
- [ ] Proposer l'analyse complète à la fin d'une partie contre le robot. L'onglet « Rapport » existe, mais rien n'y invite.
- [ ] Bouton « Rejouer à partir d'ici » depuis les moments du rapport.
- Déjà fait : précision des deux camps, décompte des fautes, moments décisifs, gestion du temps, ouverture.
- Point de départ : `GameReport.moves` contient déjà `winBefore` et `winAfter`, du point de vue du joueur qui joue le coup. Il faut les ramener au point de vue des Blancs pour tracer la courbe.

**Analyse par lot**
- [ ] Action du type « Analyser mes 10 dernières parties » dans la liste Chess.com, en tenant compte des filtres.
- [ ] Avancement global et annulation de tout le lot.
- Point de départ : `useReportStore.enqueue(id, load)` gère déjà une file. Elle est perdue si la page est fermée ; seules les évaluations déjà calculées restent en cache.

**Export Lichess**, avec repli dans cet ordre :
- [ ] 1. `POST https://lichess.org/api/import` avec le PGN, puis ouverture de l'adresse reçue dans un nouvel onglet.
- [ ] 2. En cas de refus CORS ou d'erreur, formulaire envoyé vers la page d'import dans un nouvel onglet.
- [ ] 3. En dernier recours, copie du PGN et ouverture de `https://lichess.org/paste`.
- [ ] En-têtes PGN complets : ajouter ECO et Opening. Niveau du robot et lien Chess.com : contrôler qu'ils ressortent bien à l'export.
- À vérifier d'abord : CORS, limites de débit et acceptation des variantes par l'API, rien n'a encore été testé.
- À prévoir : ouvrir l'onglet dès le clic, sinon le navigateur peut le bloquer. Prévenir l'utilisateur que la partie est envoyée à Lichess.
- Point de départ : `exportPgn` (`src/domain/pgn/exportPgn.ts`) et `openingOfLine` (`src/openings/game.ts`).

### Phase 9 : persistance, historique, thèmes et finitions

- [ ] Mémoriser les réglages. Aujourd'hui, le thème clair/sombre, la barre d'évaluation et le nombre de meilleurs coups reviennent à leur valeur par défaut au rechargement.
- [ ] Onglet ou écran « Réglages ».
- [ ] Plusieurs thèmes d'échiquier et de pièces. Vérifier la licence de chaque jeu de pièces.
- [ ] Coordonnées affichables ou masquables.
- [ ] Historique des parties plus complet que la liste de l'accueil (recherche, filtres).
- [ ] Révision de l'accessibilité : clavier et contrastes dans les deux thèmes.
- Déjà fait : sauvegarde automatique, reprise d'une partie, sons et leur coupure mémorisée.
- Piste : proposer un export et un import de toutes les données, car vider les données du navigateur efface tout. Ce n'est pas demandé dans le cahier des charges.

### Phase 10 : « Ma progression » et exercices

- [ ] Page alimentée par toutes les parties analysées, contre le robot et Chess.com.
- [ ] Précision moyenne dans le temps.
- [ ] Répartition des erreurs par thème (tactique, positionnel, ouverture, finale, temps).
- [ ] Ouvertures les plus jouées et taux de réussite.
- [ ] Exercices « trouve le bon coup » à partir des gaffes de l'utilisateur.
- [ ] Erreurs récurrentes, par exemple « tu laisses souvent des pièces en prise en blitz ».
- Point de départ : chaque faute du rapport porte déjà `theme`, `motif`, `bestUci` et le temps du coup. L'ouverture des parties Chess.com est dans la table `chesscomOpenings`.
- Manque : le rapport ne contient ni le camp de l'utilisateur, ni la cadence, ni l'ouverture, ni la position. Il faut les retrouver dans `games`, `chesscomGames` et `chesscomPgns`, ou les ajouter au rapport avec une nouvelle version de la base et une solution pour les rapports existants.
- À décider : accepter plusieurs bonnes réponses dans un exercice quand les premiers choix du moteur se valent.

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

1. Demander à l'utilisateur s'il veut enregistrer `CLAUDE.md` et `HANDOFF.md`, et d'où viennent ses quatre sons.
2. Obtenir son accord pour la phase 8.
3. Commencer par tester l'API d'import de Lichess depuis un navigateur, car c'est la principale inconnue. Utiliser une partie fictive : l'envoi la publie sur Lichess, donc demander son accord avant.

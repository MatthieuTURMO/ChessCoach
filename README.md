# ChessCoach

Application web locale pour jouer contre Stockfish, explorer des variantes et analyser ses parties.

État : **phase 10** (partie contre Stockfish, analyse et explication des coups, indices, éditeur de
variantes, import et export PGN, parties Chess.com, rapport de partie, analyse par lot, export vers
Lichess, ouvertures, réglages mémorisés, thèmes, historique, progression et exercices).

## Lancer

Prérequis : Node 24.15 ou plus récent. Les commandes `npm run` trouvent seules la version
installée par fnm (`.node-version`), même si le terminal utilise un Node plus ancien.

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # site statique dans dist/
```

## Publier sur GitHub Pages

Le workflow `.github/workflows/deploy.yml` lance les tests, compile le site et le publie à chaque
push sur `main` (ou à la main depuis l'onglet Actions). Réglage à faire une seule fois dans le
dépôt : Settings → Pages → Build and deployment → Source : **GitHub Actions**. Le site est ensuite à
l'adresse `https://<pseudo>.github.io/<dépôt>/`.

Le site compilé utilise des chemins relatifs : il fonctionne dans ce sous-dossier sans réglage, et
`npm run dev` reste inchangé en local.

Pour essayer une branche avant de la fusionner : onglet Actions → « Déploiement GitHub Pages » →
Run workflow, laisser `main` comme branche du workflow et écrire le nom de la branche à essayer dans
le champ prévu. Elle est publiée à l'adresse du site suivie de `apercu/`, sans changer le site. Le
déploiement suivant de `main` retire cet aperçu. L'aperçu et le site partagent les mêmes données.

Les données (parties, rapports, cache d'analyse) sont stockées dans le navigateur et propres à
chaque adresse : les parties enregistrées sur `localhost:5173` n'apparaissent pas sur le site publié,
et inversement. Pour passer une partie de l'un à l'autre, utiliser l'export et l'import PGN.

## Protection contre les fuites de secrets

Le dépôt étant public, chaque commit est vérifié par `scripts/check-secrets.cjs` : fichiers interdits
(`.env`, clés et certificats, clés SSH, `credentials*.json`, `.claude/settings.local.json`,
`*.local`) et motifs de secrets dans le contenu indexé (clés d'API Anthropic, OpenAI, Google, AWS,
jetons GitHub, Slack, npm et JWT, clés privées, URL avec identifiants, mots de passe écrits en dur).
Les fichiers de plus de 1 Mo sont signalés sans bloquer.

- Le hook git `.githooks/pre-commit` s'applique à tous les commits ; `npm install` l'active
  (`git config core.hooksPath .githooks`).
- `npm run check-secrets` vérifie les fichiers indexés, `node scripts/check-secrets.cjs --all` tous
  les fichiers suivis.
- Faux positif : ajouter le commentaire `secret-scan:ignore` sur la ligne concernée.
- Contournement volontaire, à éviter : `git commit --no-verify`.

Avec Claude Code, le sous-agent `secret-guard` (`.claude/agents/`) relit en plus les changements
avant chaque commit pour repérer ce que les motifs ne voient pas (données personnelles, chemins
locaux, parties privées), et un hook de `.claude/settings.json` lance le même scanner.

## Pièces prises

Dans tous les modes, chaque joueur a à côté de son nom les pièces qu'il a prises, et le joueur en
avance son avantage matériel (« +1 » pour un pion). Valeurs : pion 1, cavalier et fou 3, tour 5,
dame 9 (`PIECE_VALUE` dans `src/domain/chess/exchange.ts`). L'affichage suit la position montrée, y
compris dans une variante. L'avantage compte le matériel sur l'échiquier : une promotion le modifie
sans qu'aucune pièce ne soit prise.

## Réglages

Le bouton ⚙ ouvre les réglages depuis n'importe quel écran : thème clair ou sombre, couleurs de
l'échiquier, jeu de pièces, coordonnées, barre d'évaluation, nombre de meilleurs coups, sons et
statistiques de maîtres. Ils sont mémorisés dans le navigateur (`localStorage`) ; une valeur
illisible reprend sa valeur par défaut.

- Couleurs et jeux de pièces : `src/config/appearance.ts`. Un test vérifie que les coordonnées
  restent lisibles et que les douze images de chaque jeu existent.
- Images, auteurs et licences des pièces : `public/pieces/README.md`.

## Clavier et accessibilité

- ← → naviguent, ↑ ↓ changent de variante, F retourne l'échiquier, Échap efface les flèches.
- M (ou Tab) ouvre un champ pour jouer sans souris : `Cf3`, `Nf3`, `e2e4` ou `O-O`. En français,
  R désigne le roi ; `Rb1` n'est lu comme un coup de tour anglais que si le roi ne peut pas y aller.
- Le dernier coup est annoncé aux lecteurs d'écran. L'échiquier lui-même n'est pas décrit case par case.
- L'animation des pièces est coupée si le système demande de réduire les animations.
- `npm test` vérifie le contraste des textes (4,5:1) dans les deux thèmes.

## Dessiner sur l'échiquier

Dans tous les modes, y compris pendant une partie normale contre le robot, un glisser au clic droit
dessine une flèche orange et un clic droit entoure une case. Maj dessine en rouge, Alt en bleu, les
deux en vert. Couleurs, épaisseur et transparence se règlent dans `src/config/drawing.ts`.

- Une flèche qui suit le déplacement d'un cavalier est tracée en angle droit.
- Redessiner la même flèche l'efface ; Échap efface tous les dessins de la position affichée.
- Les dessins sont propres à chaque position, enregistrés avec la partie et exportés en PGN.

## Régler les niveaux

Tout est dans `src/config/levels.ts` : nom, Elo affiché, force et budget de recherche.

## Régler l'analyse

- `src/config/analysis.ts` : profondeur, temps maximal et nombre de lignes. Après un changement
  de moteur ou de nombre de lignes, l'identifiant du cache change et les positions sont réévaluées.
- `src/config/classification.ts` : seuils d'imprécision, d'erreur et de gaffe, exprimés en points
  de probabilité de gain perdus (formule de Lichess).

Le verdict du coup affiché apparaît aussi sur l'échiquier, en pastille dans le coin de la case
d'arrivée de la pièce : `!!` brillant, `!` critique, `★` meilleur coup, `?!` imprécision, `?`
erreur, `??` gaffe (les coups excellents ou bons n'en ont pas). Une annotation manuelle remplace
le verdict du moteur. Rien n'est affiché tant qu'une partie normale n'est pas terminée.

Les évaluations sont conservées dans IndexedDB (base `chesscoach`). Elles ne tiennent pas compte
de l'historique : une nulle par répétition n'est pas vue par l'analyse.

## Explications

Après un coup, `src/explain/` compare la suite du coup joué et celle du meilleur coup, dans cet ordre :

1. faits certains : mat permis ou manqué, matériel perdu ou gagné une fois les échanges terminés ;
2. motif tactique (fourchette, clouage, enfilade…), seulement si la suite du moteur l'exploite ;
3. constats positionnels vérifiables sur l'échiquier (roque, pions, développement, activité).

Si rien ne ressort, l'application le dit et montre les deux suites. Chaque raison porte un thème
(tactique, positionnel, ouverture, finale). Un constat positionnel décrit ce que fait le coup ;
ce n'est pas forcément la raison exacte de l'évaluation.

Une raison tirée de la suite du moteur (matériel perdu ou gagné, avec son motif, mat, promotion)
a un bouton « Afficher » : l'échiquier montre cette variante, placée sur le coup où le motif
apparaît (par exemple la fourchette adverse), avec les pièces concernées entourées ou fléchées.
On avance et recule dans la variante, puis « Revenir à la partie » retrouve la position du coup
commenté ; la partie n'est pas modifiée. Disponible en entraînement et sur les parties terminées
ou importées (`src/explain/demo.ts`).

- Réglages : `src/config/explanation.ts`
- Phrases : `src/i18n/explain.fr.ts`
- Autre source d'explications : implémenter `ExplanationProvider` (`src/explain/types.ts`)

## Parties Chess.com

Sur l'accueil, « Voir mes parties » demande le pseudo, puis télécharge les derniers mois depuis
l'API publique de Chess.com (parties terminées uniquement). « Synchroniser » ne reprend que les
mois qui ont pu changer ; « Charger un mois plus ancien » remonte le temps. Les requêtes partent
une par une, avec une pause et de nouveaux essais en cas de limite de débit.

- Seuls le pseudo et les mois demandés sont envoyés. Les parties restent dans IndexedDB.
- Chess.com ne permet pas de télécharger une partie par son lien : l'application la cherche dans
  les archives du joueur.
- L'API répond 403 à certains navigateurs automatisés (protection Cloudflare) ; un navigateur
  normal n'est pas concerné.
- Réglages : `src/config/chesscom.ts`

« Analyser mes dernières parties » lance d'un coup l'analyse des 10 parties les plus récentes qui
n'ont pas encore de rapport, parmi celles que les filtres retiennent. L'avancement porte sur tout le
lot, et « Annuler tout le lot » arrête le reste sans perdre les rapports déjà faits. Taille du lot :
`batchSize` dans `src/config/chesscom.ts`.

## Rapport de partie

L'onglet « Rapport » analyse tous les coups avec plusieurs moteurs en parallèle (un quart des
cœurs, quatre au plus). La file d'attente est perdue si la page est fermée, mais les positions
déjà évaluées restent en cache. Seuils des moments décisifs et de la gestion du temps :
`src/config/report.ts`. La précision suit la formule de Lichess ; elle diffère donc de celle
de Chess.com.

À la fin d'une partie normale contre le robot, l'application propose cette analyse sous
l'échiquier. Dans le rapport :

- la courbe montre les chances de gain des Blancs (blanc en bas, noir en haut) ; un clic, un
  glissement ou les flèches du clavier affichent la position. Les points marquent les erreurs et les
  gaffes, plus gros pour les gaffes ;
- chaque moment décisif a un bouton « Rejouer à partir d'ici », qui lance une nouvelle partie contre
  le robot depuis la position d'avant la faute.

## Export vers Lichess

« Position et export » → « Envoyer à Lichess » importe la partie sur lichess.org et l'ouvre dans un
nouvel onglet. Rien n'est envoyé sans ce clic. La partie, avec tes commentaires, devient visible par
toute personne qui a le lien, et Lichess peut retirer les variantes.

Trois moyens sont essayés dans l'ordre : l'API de Lichess ; si elle refuse ou ne répond pas, le
formulaire d'import dans l'onglet ouvert ; en dernier recours, un bouton copie le PGN et ouvre la
page où le coller. Le navigateur ne permet pas de savoir si le formulaire a réussi : le bouton de
copie est donc proposé dans tous les cas. Réglages : `src/config/lichess.ts`.

Tous les exports PGN contiennent l'ouverture reconnue (`ECO` et `Opening`, en anglais), le niveau
du robot et, pour une partie Chess.com, son lien (`Link`).

## Ouvertures

Le nom, la variante et le code ECO viennent de la base libre lichess-org/chess-openings, copiée
dans `src/openings/data/`. La reconnaissance se fait par position : l'ordre des coups ne compte
pas. « Hors théorie » veut dire hors de cette base, qui ne contient que les lignes nommées.
Les noms français sont produits par `src/openings/names.fr.ts`.

### Ajouter ou modifier une fiche « Idées de l'ouverture »

Une fiche est un fichier Markdown dans `src/openings/ideas/`. Aucun code à modifier :

```
---
titre: Défense Owen
ouvertures: Owen Defense
ligne: 1. e4 b6
---

## Grandes idées

- Une idée par tiret, avec du **gras** si besoin.
- **Un piège.** Une suite de coups s'écrit entre accents graves. `1. e4 b6 2. d4 Bb7`
```

- `ouvertures` : débuts de noms anglais de la base, séparés par `|`. La fiche au nom le plus
  long l'emporte : `Sicilian Defense: Najdorf Variation` passe avant `Sicilian Defense`.
- Les suites de coups utilisent la notation PGN anglaise (K, Q, R, B, N) depuis la position de
  départ ; elles sont affichées en français et peuvent être ajoutées en variante.
- Les titres `##` sont libres ; une section vide (« À compléter ») n'est pas affichée.
- `npm test` vérifie les noms et la légalité des coups.

Les notes saisies sous une fiche restent dans IndexedDB (table `openingNotes`).

### Statistiques des maîtres

Désactivées par défaut. Si la case est cochée, la position affichée est envoyée à
`explorer.lichess.org`. La base des parties d'amateurs demande un compte Lichess : elle n'est
pas utilisée.

## Ma progression

La page « Ma progression », ouverte depuis l'accueil, résume toutes les parties analysées contre le
robot et celles du pseudo Chess.com enregistré. Un PGN importé à la main n'y figure pas : rien ne dit
quel camp était le tien.

- **Précision moyenne** par semaine, ou par mois si l'historique dépasse 26 semaines.
- **Erreurs et gaffes par thème**. Le temps n'est retenu comme thème que si aucune autre raison n'a été
  trouvée ; « Sans raison simple » regroupe les fautes que l'analyse n'explique pas.
- **Erreurs récurrentes**, par cadence : une même faute doit toucher au moins 3 parties et 20 % des
  parties analysées de cette cadence. Le nombre de fautes et de parties est toujours affiché.
- **Ouvertures les plus jouées**, par famille et par couleur. La réussite est la part des points
  marqués, une nulle comptant pour moitié.
- **Exercices** : les positions où tu as fait une gaffe, dans un ordre aléatoire. Tout coup que le
  moteur ne classe pas comme une faute (moins de 5 points de probabilité de gain perdus) est accepté,
  pas seulement le premier choix. Les résultats des exercices ne sont pas conservés.

Réglages : `src/config/progress.ts`. À l'ouverture de la page, les rapports créés avant cette phase
sont complétés à partir des évaluations en cache, sans changer leurs verdicts.

## Parties enregistrées

Chaque partie ou analyse est enregistrée dans IndexedDB (table `games`) pendant l'édition, et
se rouvre depuis l'accueil. « Tout l'historique » les liste toutes, avec une recherche (joueur ou
événement), des filtres par type, résultat et période, et un tri. Le résultat est celui de
l'utilisateur, reconnu par son pseudo Chess.com dans les parties importées. Une copie de secours passe par `localStorage` à la fermeture de la
page. Rien ne quitte le navigateur : vider ses données de site efface les parties.

L'import accepte un ou plusieurs PGN avec variantes, commentaires, annotations, flèches et
pendules. Chess960 et les autres variantes du jeu sont refusées.

## Structure

- `src/config/` : niveaux et cadences
- `src/domain/` : règles, arbre de coups, PGN, pendule et résultats, en TypeScript pur
- `src/analysis/` : file d'analyses, probabilité de gain et classification
- `src/explain/` : motifs tactiques, constats positionnels et choix des raisons
- `src/chesscom/` : client de l'API, lecture des réponses et filtres
- `src/openings/` : base d'ouvertures, reconnaissance, noms français et fiches
- `src/report/` : précision, moments décisifs et temps par coup
- `src/progress/` : statistiques sur l'ensemble des parties analysées, chargées par `progressStore` ;
  les exercices sont dans `exerciseStore`
- `src/db/` : base IndexedDB (Dexie) et cache des évaluations
- `src/engine/` : pilote UCI, Web Worker et robot
- `src/stores/` : état Zustand (`boardStore` pour l'arbre affiché, `gameStore` pour la partie,
  `analysisStore` pour les évaluations, `previewStore` pour l'aperçu des suites,
  `settingsStore` pour les réglages mémorisés,
  `library` pour l'enregistrement, `openingStore` pour les ouvertures, `chesscomStore` et `reportStore` pour les parties importées)
- `src/audio/` : choix et lecture des sons des coups. Les fichiers sont dans `public/sounds/` (sons libres de Lichess, AGPL v3+) : pour en changer un, remplacer le fichier en gardant son nom
- `src/ui/` : composants React
- `src/i18n/` : textes de l'interface
- `scripts/` : lanceur Node et copie du moteur dans `public/engine/`

## Licence

GPL-3.0-or-later, car le projet utilise chessground et chessops (GPL-3.0-or-later).
Stockfish (paquet npm `stockfish`) est sous GPL-3.0 ; sa licence est copiée avec le moteur
dans `engine/Copying.txt`. Distribuer l'application ou la mettre en ligne impose de fournir
ses sources sous la même licence.

La base d'ouvertures lichess-org/chess-openings est dans le domaine public (CC0 1.0).

Les sons des coups viennent de Lichess (auteur : Enigmahack, AGPL v3 ou ultérieure) ; détails et
licence dans `public/sounds/`.

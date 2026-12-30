# Jeux de pièces

Copiés du dépôt de [Lichess](https://github.com/lichess-org/lila/tree/master/public/piece), contenu
inchangé. Licences relevées dans son fichier `COPYING.md`, toutes compatibles avec celle du projet
(GPL-3.0-or-later).

| Dossier | Auteur | Licence |
|---|---|---|
| `merida` | Armando Hernandez Marroquin | [GPL v2 ou ultérieure](https://www.gnu.org/licenses/gpl-2.0.txt) |
| `chessnut` | [Alexis Luengas](https://github.com/LexLuengas/chessnut-pieces) | Apache 2.0 (voir `chessnut/LICENSE.txt`) |
| `rhosgfx` | [RhosGFX](https://rhosgfx.itch.io/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Le jeu par défaut, « Cburnett » (Colin M.L. Burnett, GPL v2 ou ultérieure), vient du paquet
`@lichess-org/chessground`.

Pour ajouter un jeu : un dossier contenant `wK.svg`, `wQ.svg`… `bP.svg`, puis une ligne dans
`src/config/appearance.ts`.

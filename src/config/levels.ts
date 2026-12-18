/**
 * Niveaux du robot : le seul fichier à modifier pour les régler.
 *
 * - `elo` : valeur affichée. C'est une estimation, surtout sous 1320, car
 *   Stockfish ne sait pas viser un Elo plus bas (plage UCI_Elo : 1320 à 3190).
 * - `strength.kind = 'elo'` : force bridée par le moteur lui-même.
 * - `strength.kind = 'skill'` : Skill Level (0 à 20) et erreurs volontaires.
 *   `mistakeRate` est la probabilité de jouer un coup inférieur, qui ne perd
 *   pas plus de `maxLossCp` centipions par rapport au meilleur.
 * - `limit` : budget de recherche par coup.
 */
export interface Level {
  id: number;
  name: { fr: string };
  elo: number;
  strength:
    | { kind: 'elo'; uciElo: number }
    | { kind: 'skill'; skill: number; mistakeRate: number; maxLossCp: number };
  limit: { depth: number } | { movetimeMs: number };
}

export const LEVELS: readonly Level[] = [
  { id: 1, name: { fr: 'Débutant' }, elo: 400, strength: { kind: 'skill', skill: 0, mistakeRate: 0.45, maxLossCp: 900 }, limit: { depth: 1 } },
  { id: 2, name: { fr: 'Novice' }, elo: 650, strength: { kind: 'skill', skill: 0, mistakeRate: 0.28, maxLossCp: 500 }, limit: { depth: 2 } },
  { id: 3, name: { fr: 'Amateur' }, elo: 900, strength: { kind: 'skill', skill: 0, mistakeRate: 0.15, maxLossCp: 350 }, limit: { depth: 3 } },
  { id: 4, name: { fr: 'Occasionnel' }, elo: 1150, strength: { kind: 'skill', skill: 1, mistakeRate: 0.06, maxLossCp: 250 }, limit: { depth: 4 } },
  { id: 5, name: { fr: 'Joueur régulier' }, elo: 1350, strength: { kind: 'elo', uciElo: 1350 }, limit: { movetimeMs: 300 } },
  { id: 6, name: { fr: 'Joueur de club' }, elo: 1550, strength: { kind: 'elo', uciElo: 1550 }, limit: { movetimeMs: 300 } },
  { id: 7, name: { fr: 'Bon joueur de club' }, elo: 1750, strength: { kind: 'elo', uciElo: 1750 }, limit: { movetimeMs: 400 } },
  { id: 8, name: { fr: 'Confirmé' }, elo: 2000, strength: { kind: 'elo', uciElo: 2000 }, limit: { movetimeMs: 500 } },
  { id: 9, name: { fr: 'Expert' }, elo: 2250, strength: { kind: 'elo', uciElo: 2250 }, limit: { movetimeMs: 700 } },
  { id: 10, name: { fr: 'Maître' }, elo: 2500, strength: { kind: 'elo', uciElo: 2500 }, limit: { movetimeMs: 1000 } },
];

export const DEFAULT_LEVEL_ID = 3;

export function levelById(id: number): Level {
  const level = LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Niveau inconnu : ${id}`);
  return level;
}

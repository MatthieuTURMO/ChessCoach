import type { Color } from '../chess/position';
import type { Clock, TimeControl } from '../clock/clock';
import type { GameResult } from './result';

/** normal : partie officielle, sans aide. training : annulation et variantes libres. */
export type GameMode = 'normal' | 'training';

export interface GameSetup {
  mode: GameMode;
  playerColor: Color;
  levelId: number;
  /** Ignoré en entraînement : une pendule n'a pas de sens si l'on revient en arrière. */
  timeControl: TimeControl | null;
}

/** Partie contre le robot. */
export interface Game {
  mode: GameMode;
  playerColor: Color;
  levelId: number;
  clock: Clock | null;
  /** Mode normal uniquement ; en entraînement, la fin dépend de la branche affichée. */
  result: GameResult | null;
  drawDeclinedPly: number | null;
}

/** free : échiquier libre. bot : contre le robot. import : PGN. */
export type BoardKind = 'free' | 'bot' | 'import';

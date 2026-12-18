import type { Color } from '../domain/chess/position';

export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily';
export type Outcome = 'win' | 'loss' | 'draw';

export interface ChesscomPlayer {
  username: string;
  rating: number | null;
}

/** Partie terminée, vue par le joueur `player`. Le PGN est rangé à part : il est lourd. */
export interface ChesscomGame {
  /** `player|uuid` : deux joueurs du même PC peuvent avoir joué la même partie. */
  key: string;
  /** Identifiant de la partie dans ChessCoach, commun aux deux joueurs. */
  id: string;
  /** Pseudo en minuscules. */
  player: string;
  /** AAAA/MM, mois de l'archive. */
  month: string;
  url: string;
  endTime: number;
  timeClass: TimeClass;
  timeControl: string;
  rated: boolean;
  white: ChesscomPlayer;
  black: ChesscomPlayer;
  color: Color;
  outcome: Outcome;
  eco: string | null;
  opening: string | null;
}

export interface ParsedMonth {
  games: { game: ChesscomGame; pgn: string }[];
  /** Parties d'une autre variante du jeu, ou illisibles. */
  ignored: number;
}

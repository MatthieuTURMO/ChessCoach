import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { ChesscomGame } from '../chesscom/types';
import type { PositionEval } from '../analysis/evaluation';
import type { Color } from '../domain/chess/position';
import type { BoardKind, Game } from '../domain/game/game';
import type { GameTree, NodeId } from '../domain/tree/types';
import type { GameReport } from '../report/report';

export interface EvalRecord {
  /** Moteur et position, voir EvalCache. */
  key: string;
  /** Profondeur demandée : la recherche a pu s'arrêter avant, faute de temps. */
  targetDepth: number;
  evaluation: PositionEval;
}

export interface SavedGame {
  id: string;
  kind: BoardKind;
  createdAt: number;
  updatedAt: number;
  tree: GameTree;
  currentId: NodeId;
  orientation: Color;
  /** Partie contre le robot, pendule figée. */
  game: Game | null;
}

/** Mois disponibles sur Chess.com, du plus récent au plus ancien. */
export interface ChesscomPlayerRecord {
  player: string;
  months: string[];
  syncedAt: number;
}

/** Mois déjà téléchargé. */
export interface ChesscomMonthRecord {
  player: string;
  month: string;
  fetchedAt: number;
  count: number;
  /** Parties d'une autre variante du jeu. */
  ignored: number;
}

/** Ouverture reconnue d'une partie Chess.com ; null si la base ne la connaît pas. */
export interface ChesscomOpeningRecord {
  id: string;
  eco: string | null;
  /** Nom d'origine, en anglais. */
  name: string | null;
}

class ChessCoachDb extends Dexie {
  evals!: Table<EvalRecord, string>;
  games!: Table<SavedGame, string>;
  chesscomGames!: Table<ChesscomGame, string>;
  chesscomPgns!: Table<{ id: string; pgn: string }, string>;
  chesscomMonths!: Table<ChesscomMonthRecord, [string, string]>;
  chesscomPlayers!: Table<ChesscomPlayerRecord, string>;
  /** Rapports d'analyse, identifiés comme la partie dans `games`. */
  reports!: Table<GameReport, string>;
  chesscomOpenings!: Table<ChesscomOpeningRecord, string>;
  /** Notes personnelles, identifiées comme les fiches d'ouverture. */
  openingNotes!: Table<{ id: string; text: string }, string>;

  constructor() {
    super('chesscoach');
    this.version(1).stores({ evals: 'key' });
    this.version(2).stores({ games: 'id, updatedAt' });
    this.version(3).stores({
      chesscomGames: 'key, player',
      chesscomPgns: 'id',
      chesscomMonths: '[player+month], player',
      chesscomPlayers: 'player',
      reports: 'id',
    });
    this.version(4).stores({ chesscomOpenings: 'id', openingNotes: 'id' });
  }
}

export const db = new ChessCoachDb();

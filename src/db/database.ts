import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { PositionEval } from '../analysis/evaluation';
import type { Color } from '../domain/chess/position';
import type { BoardKind, Game } from '../domain/game/game';
import type { GameTree, NodeId } from '../domain/tree/types';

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

class ChessCoachDb extends Dexie {
  evals!: Table<EvalRecord, string>;
  games!: Table<SavedGame, string>;

  constructor() {
    super('chesscoach');
    this.version(1).stores({ evals: 'key' });
    this.version(2).stores({ games: 'id, updatedAt' });
  }
}

export const db = new ChessCoachDb();

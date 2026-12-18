import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { PositionEval } from '../analysis/evaluation';

export interface EvalRecord {
  /** Moteur et position, voir EvalCache. */
  key: string;
  /** Profondeur demandée : la recherche a pu s'arrêter avant, faute de temps. */
  targetDepth: number;
  evaluation: PositionEval;
}

class ChessCoachDb extends Dexie {
  evals!: Table<EvalRecord, string>;

  constructor() {
    super('chesscoach');
    this.version(1).stores({ evals: 'key' });
  }
}

export const db = new ChessCoachDb();

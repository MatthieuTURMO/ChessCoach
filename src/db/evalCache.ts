import type { PositionEval } from '../analysis/evaluation';
import { ANALYSIS_ENGINE_ID } from '../config/analysis';
import { positionKey } from '../domain/chess/position';
import { db } from './database';

export interface EvalCache {
  /** Évaluation au moins aussi profonde que demandé, sinon null. */
  get(fen: string, depth: number): Promise<PositionEval | null>;
  put(fen: string, targetDepth: number, evaluation: PositionEval): Promise<void>;
}

const keyOf = (fen: string) => `${ANALYSIS_ENGINE_ID}|${positionKey(fen)}`;

/** Cache IndexedDB. S'il est indisponible (navigation privée), on analyse sans cache. */
export const dexieEvalCache: EvalCache = {
  async get(fen, depth) {
    try {
      const record = await db.evals.get(keyOf(fen));
      return record && record.targetDepth >= depth ? record.evaluation : null;
    } catch {
      return null;
    }
  },
  async put(fen, targetDepth, evaluation) {
    try {
      await db.transaction('rw', db.evals, async () => {
        const existing = await db.evals.get(keyOf(fen));
        if (existing && existing.targetDepth > targetDepth) return;
        await db.evals.put({ key: keyOf(fen), targetDepth, evaluation });
      });
    } catch {
      // Le cache est facultatif.
    }
  },
};

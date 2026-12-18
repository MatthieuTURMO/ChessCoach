import { create } from 'zustand';
import { AnalysisQueue } from '../analysis/AnalysisQueue';
import type { AnalysisRequest } from '../analysis/AnalysisQueue';
import type { EvalsByPosition } from '../analysis/classify';
import type { PositionEval } from '../analysis/evaluation';
import { ANALYSIS } from '../config/analysis';
import { dexieEvalCache } from '../db/evalCache';
import { positionKey, turnOf } from '../domain/chess/position';
import { getNode } from '../domain/tree/tree';
import type { GameTree, NodeId } from '../domain/tree/types';
import { UciEngine } from '../engine/UciEngine';
import { createWorkerTransport } from '../engine/workerTransport';
import type { Game } from './gameStore';

export type BestMovesCount = 0 | 1 | 2 | 3;

export interface AnalysisTarget {
  fen: string;
  /** Positions avant et après le coup à classer. */
  feedback: readonly string[];
  /** Finir de classer le coup même si l'utilisateur passe à une autre position. */
  keepFeedback: boolean;
}

interface AnalysisState {
  /** Évaluations terminées, par position. */
  evals: EvalsByPosition;
  /** Évaluation provisoire de la position affichée. */
  live: { key: string; evaluation: PositionEval } | null;
  failed: boolean;
  showBar: boolean;
  bestMoves: BestMovesCount;
  follow(target: AnalysisTarget): void;
  stop(): void;
  retry(): void;
  /** Ajoute des évaluations calculées ailleurs, sans remplacer les plus profondes. */
  remember(evals: EvalsByPosition): void;
  setShowBar(showBar: boolean): void;
  setBestMoves(count: BestMovesCount): void;
}

const PRIORITY = { background: 1, displayed: 2, feedback: 3 } as const;

export function evalOf(
  state: Pick<AnalysisState, 'evals' | 'live'>,
  fen: string,
): PositionEval | null {
  const key = positionKey(fen);
  return state.evals[key] ?? (state.live?.key === key ? state.live.evaluation : null);
}

/**
 * Coup à commenter : le coup affiché ou, contre le robot, mon dernier coup
 * quand c'est la réponse du robot qui est affichée.
 */
export function feedbackNodeId(
  game: Game | null,
  tree: GameTree,
  currentId: NodeId,
): NodeId | null {
  const node = getNode(tree, currentId);
  if (node.parentId === null) return null;
  const parent = getNode(tree, node.parentId);
  const isBotMove = game && !game.result && turnOf(parent.fen) !== game.playerColor;
  if (!isBotMove) return node.id;
  return parent.parentId === null ? null : parent.id;
}

export function createAnalysisStore(queue: Pick<AnalysisQueue, 'analyze'>) {
  let current = new AbortController();
  let session = new AbortController();
  let lastTarget: AnalysisTarget | null = null;

  return create<AnalysisState>()((set, get) => {
    function request(
      fen: string,
      limits: AnalysisRequest['limits'],
      priority: number,
      signal: AbortSignal,
    ) {
      const key = positionKey(fen);
      const isDisplayed = lastTarget !== null && positionKey(lastTarget.fen) === key;
      queue
        .analyze({
          fen,
          limits,
          priority,
          signal,
          onUpdate: isDisplayed
            ? (evaluation) => {
                if (!signal.aborted) set({ live: { key, evaluation } });
              }
            : undefined,
        })
        .then((evaluation) => {
          const known = get().evals[key];
          if (known && known.depth >= evaluation.depth) return;
          set(({ evals }) => ({ evals: { ...evals, [key]: evaluation } }));
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          console.error('Analyse interrompue', error);
          set({ failed: true });
        });
    }

    return {
      evals: {},
      live: null,
      failed: false,
      showBar: true,
      bestMoves: 0,

      follow(target) {
        current.abort();
        current = new AbortController();
        lastTarget = target;
        set({ live: null });
        request(target.fen, ANALYSIS.displayed, PRIORITY.displayed, current.signal);
        for (const fen of target.feedback) {
          request(fen, ANALYSIS.feedback, PRIORITY.feedback, current.signal);
          if (target.keepFeedback) {
            request(fen, ANALYSIS.feedback, PRIORITY.background, session.signal);
          }
        }
      },
      stop() {
        current.abort();
        session.abort();
        session = new AbortController();
        lastTarget = null;
        set({ live: null, failed: false });
      },
      retry() {
        set({ failed: false });
        if (lastTarget) get().follow(lastTarget);
      },
      remember(added) {
        set(({ evals }) => {
          const merged: Record<string, PositionEval> = { ...evals };
          for (const [key, evaluation] of Object.entries(added)) {
            const known = merged[key];
            if (!known || known.depth < evaluation.depth) merged[key] = evaluation;
          }
          return { evals: merged };
        });
      },
      setShowBar: (showBar) => set({ showBar }),
      setBestMoves: (bestMoves) => set({ bestMoves }),
    };
  });
}

export const useAnalysisStore = createAnalysisStore(
  new AnalysisQueue(() => new UciEngine(createWorkerTransport()), dexieEvalCache),
);

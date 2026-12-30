import { create } from 'zustand';
import { classifyMove } from '../analysis/classify';
import type { PositionEval } from '../analysis/evaluation';
import { playUci } from '../domain/chess/position';
import type { PlayedMove } from '../domain/chess/position';
import { gameLine } from '../domain/tree/tree';
import type { GameTree, MoveNode } from '../domain/tree/types';
import type { Blunder } from '../progress/progress';
import { isError } from '../report/report';
import { chesscomTree } from './chesscomStore';
import { engineEvaluator } from './reportStore';
import type { Evaluator } from './reportStore';

/** `wrong` : un coup a été refusé, on peut réessayer. `done` : plus d'exercice. */
export type ExerciseStatus =
  | 'loading' | 'ready' | 'checking' | 'wrong' | 'solved' | 'revealed' | 'failed' | 'done';

interface ExerciseState {
  exercises: readonly Blunder[];
  index: number;
  status: ExerciseStatus;
  /** Position à jouer et coup de la partie. */
  position: MoveNode | null;
  played: MoveNode | null;
  /** Dernier coup essayé, et ce qu'il perd une fois vérifié. */
  attempt: (PlayedMove & { winLoss: number }) | null;
  /** Meilleur coup, connu une fois l'exercice terminé. */
  best: PlayedMove | null;
  start(exercises: readonly Blunder[]): void;
  play(uci: string): Promise<void>;
  reveal(): Promise<void>;
  next(): void;
  /** Recharge l'exercice après un échec du moteur. */
  retry(): void;
  /** Libère le moteur. */
  stop(): void;
}

const EMPTY = { status: 'loading', position: null, played: null, attempt: null, best: null } as const;

export function createExerciseStore(
  createEvaluator: () => Evaluator,
  loadTree: (gameId: string) => Promise<GameTree>,
) {
  let evaluator: Evaluator | null = null;
  let controller = new AbortController();

  return create<ExerciseState>()((set, get) => {
    const evaluate = (fen: string, signal: AbortSignal): Promise<PositionEval> => {
      evaluator ??= createEvaluator();
      return evaluator.evaluate(fen, signal);
    };

    /** Une étape abandonnée ne change plus rien ; une erreur devient un message. */
    async function guard(task: (signal: AbortSignal) => Promise<Partial<ExerciseState>>) {
      const { signal } = controller;
      try {
        const patch = await task(signal);
        if (!signal.aborted) set(patch);
      } catch (error) {
        if (signal.aborted) return;
        console.error('Exercice interrompu', error);
        set({ status: 'failed' });
      }
    }

    function open(index: number) {
      controller.abort();
      controller = new AbortController();
      const exercise = get().exercises[index];
      set({ ...EMPTY, index, ...(!exercise && { status: 'done' }) });
      if (!exercise) return;
      void guard(async () => {
        const line = gameLine(await loadTree(exercise.gameId));
        const position = line[exercise.index];
        const played = line[exercise.index + 1];
        if (!position || !played) throw new Error('Position introuvable');
        return { status: 'ready', position, played };
      });
    }

    const bestOf = (fen: string, { lines }: PositionEval) => {
      const best = playUci(fen, lines[0]?.pv[0] ?? '');
      if (!best) throw new Error('Aucun meilleur coup');
      return best;
    };

    return {
      ...EMPTY,
      exercises: [],
      index: 0,

      start(exercises) {
        set({ exercises });
        open(0);
      },
      async play(uci) {
        const { status, position } = get();
        if (!position || (status !== 'ready' && status !== 'wrong')) return;
        const move = playUci(position.fen, uci);
        if (!move) return;
        set({ status: 'checking', attempt: { ...move, winLoss: 0 } });
        await guard(async (signal) => {
          const before = await evaluate(position.fen, signal);
          const best = bestOf(position.fen, before);
          if (move.uci === best.uci) return { status: 'solved', best };
          const verdict = classifyMove({
            fenBefore: position.fen, fenAfter: move.fen, uci: move.uci, previousUci: position.uci,
            before, after: await evaluate(move.fen, signal),
          });
          if (!verdict) throw new Error('Coup non évalué');
          const attempt = { ...move, winLoss: verdict.winLoss };
          // Plusieurs coups peuvent se valoir : tout coup sans faute est accepté.
          return isError(verdict.kind)
            ? { status: 'wrong', attempt }
            : { status: 'solved', attempt, best };
        });
      },
      async reveal() {
        const { status, position } = get();
        if (!position || (status !== 'ready' && status !== 'wrong')) return;
        set({ status: 'checking', attempt: null });
        await guard(async (signal) => ({
          status: 'revealed',
          best: bestOf(position.fen, await evaluate(position.fen, signal)),
        }));
      },
      next: () => open(get().index + 1),
      retry: () => open(get().index),
      stop() {
        controller.abort();
        evaluator?.dispose();
        evaluator = null;
      },
    };
  });
}

export const useExerciseStore = createExerciseStore(engineEvaluator, chesscomTree);

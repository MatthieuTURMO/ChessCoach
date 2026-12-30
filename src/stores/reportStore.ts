import { create } from 'zustand';
import { AnalysisQueue } from '../analysis/AnalysisQueue';
import type { PositionEval } from '../analysis/evaluation';
import { ANALYSIS } from '../config/analysis';
import { REPORT } from '../config/report';
import { db } from '../db/database';
import { dexieEvalCache } from '../db/evalCache';
import { positionKey } from '../domain/chess/position';
import type { GameTree } from '../domain/tree/types';
import { UciEngine } from '../engine/UciEngine';
import { createWorkerTransport } from '../engine/workerTransport';
import { buildReport, reportFens } from '../report/report';
import { useAnalysisStore } from './analysisStore';

export interface ReportJob {
  id: string;
  status: 'queued' | 'running' | 'failed';
  done: number;
  total: number;
}

interface ReportState {
  /** Parties en attente, en cours ou en échec, dans l'ordre. */
  jobs: readonly ReportJob[];
  /** Ajoute une partie à la file ; `load` n'est appelé qu'au moment de l'analyser. */
  enqueue(id: string, load: () => Promise<GameTree>): void;
  cancel(id: string): void;
}

export interface Evaluator {
  evaluate(fen: string, signal: AbortSignal): Promise<PositionEval>;
  dispose(): void;
}

/** `evaluators` crée les moteurs, utilisés en parallèle et libérés une fois la file vide. */
export function createReportStore(evaluators: () => Evaluator[], now: () => number = Date.now) {
  const loaders = new Map<string, () => Promise<GameTree>>();
  let running: { id: string; controller: AbortController } | null = null;
  let pool: Evaluator[] | null = null;

  return create<ReportState>()((set, get) => {
    const patch = (id: string, change: Partial<ReportJob>) =>
      set(({ jobs }) => ({ jobs: jobs.map((job) => (job.id === id ? { ...job, ...change } : job)) }));
    const drop = (id: string) => {
      loaders.delete(id);
      set(({ jobs }) => ({ jobs: jobs.filter((job) => job.id !== id) }));
    };

    async function analyze(id: string, signal: AbortSignal): Promise<void> {
      const tree = await loaders.get(id)!();
      signal.throwIfAborted();
      const fens = [...new Map(reportFens(tree).map((fen) => [positionKey(fen), fen])).values()];
      patch(id, { total: fens.length });
      const evals: Record<string, PositionEval> = {};
      pool ??= evaluators();
      let next = 0;
      let done = 0;
      await Promise.all(
        pool.map(async (evaluator) => {
          for (let fen = fens[next++]; fen !== undefined; fen = fens[next++]) {
            evals[positionKey(fen)] = await evaluator.evaluate(fen, signal);
            signal.throwIfAborted();
            patch(id, { done: ++done });
          }
        }),
      );
      const report = buildReport(id, tree, evals, now());
      if (!report) throw new Error('Rapport incomplet');
      await db.reports.put(report);
      useAnalysisStore.getState().remember(evals);
    }

    async function runNext(): Promise<void> {
      if (running) return;
      const job = get().jobs.find(({ status }) => status === 'queued');
      if (!job) {
        pool?.forEach((evaluator) => evaluator.dispose());
        pool = null;
        return;
      }
      const controller = new AbortController();
      running = { id: job.id, controller };
      patch(job.id, { status: 'running' });
      try {
        await analyze(job.id, controller.signal);
        drop(job.id);
      } catch (error) {
        if (controller.signal.aborted) drop(job.id);
        else {
          console.error('Analyse de partie interrompue', error);
          // Arrête les autres moteurs, encore occupés par cette partie.
          controller.abort();
          patch(job.id, { status: 'failed' });
        }
      } finally {
        running = null;
        void runNext();
      }
    }

    return {
      jobs: [],
      enqueue(id, load) {
        const existing = get().jobs.find((job) => job.id === id);
        if (existing && existing.status !== 'failed') return;
        loaders.set(id, load);
        set(({ jobs }) => ({
          jobs: [...jobs.filter((job) => job.id !== id), { id, status: 'queued', done: 0, total: 0 }],
        }));
        void runNext();
      },
      cancel(id) {
        if (running?.id === id) running.controller.abort();
        else drop(id);
      },
    };
  });
}

export function engineEvaluator(): Evaluator {
  const queue = new AnalysisQueue(() => new UciEngine(createWorkerTransport()), dexieEvalCache);
  return {
    // Mêmes réglages que le retour coup par coup : les verdicts concordent.
    evaluate: (fen, signal) =>
      queue.analyze({ fen, limits: ANALYSIS.feedback, priority: 1, signal }),
    dispose: () => queue.dispose(),
  };
}

function engineEvaluators(): Evaluator[] {
  const { share, max } = REPORT.workers;
  const count = Math.max(1, Math.min(max, Math.floor(navigator.hardwareConcurrency * share)));
  return Array.from({ length: count }, engineEvaluator);
}

export const useReportStore = createReportStore(engineEvaluators);

/** Évaluations de la partie encore en cache. */
export async function cachedEvals(tree: GameTree): Promise<Record<string, PositionEval>> {
  const fens = reportFens(tree);
  const found = await Promise.all(fens.map((fen) => dexieEvalCache.get(fen, ANALYSIS.feedback.depth)));
  const evals: Record<string, PositionEval> = {};
  found.forEach((evaluation, i) => {
    if (evaluation) evals[positionKey(fens[i]!)] = evaluation;
  });
  return evals;
}

/** Recharge du cache les évaluations d'une partie déjà analysée. */
export async function loadReportEvals(tree: GameTree): Promise<void> {
  useAnalysisStore.getState().remember(await cachedEvals(tree));
}

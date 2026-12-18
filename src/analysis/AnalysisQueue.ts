import { ANALYSIS } from '../config/analysis';
import type { EvalCache } from '../db/evalCache';
import { positionKey } from '../domain/chess/position';
import type { UciEngine } from '../engine/UciEngine';
import type { EngineLine } from '../engine/uciParser';
import { terminalEval } from './evaluation';
import type { PositionEval } from './evaluation';

export interface AnalysisRequest {
  fen: string;
  limits: { depth: number; movetimeMs: number };
  /** La plus haute passe devant, et interrompt une analyse moins prioritaire. */
  priority: number;
  signal: AbortSignal;
  /** Évaluations provisoires, pour l'affichage en direct. */
  onUpdate?(evaluation: PositionEval): void;
}

interface Subscriber {
  request: AnalysisRequest;
  resolve(evaluation: PositionEval): void;
  reject(reason: unknown): void;
}

interface Job {
  key: string;
  fen: string;
  limits: AnalysisRequest['limits'];
  subscribers: Set<Subscriber>;
}

const priorityOf = (job: Job) =>
  Math.max(...[...job.subscribers].map((s) => s.request.priority));

/**
 * File d'analyses sur un moteur à pleine force, distinct de celui qui joue.
 * Deux demandes identiques partagent la même recherche, abandonnée dès que plus
 * personne ne l'attend. Une recherche interrompue par priorité reprend ensuite.
 */
export class AnalysisQueue {
  readonly #createEngine: () => UciEngine;
  readonly #cache: EvalCache;
  readonly #jobs = new Map<string, Job>();
  #engine: UciEngine | null = null;
  #running: { job: Job; controller: AbortController } | null = null;

  constructor(createEngine: () => UciEngine, cache: EvalCache) {
    this.#createEngine = createEngine;
    this.#cache = cache;
  }

  /** Libère le moteur ; il serait recréé à la prochaine analyse. */
  dispose(): void {
    this.#engine?.dispose();
    this.#engine = null;
  }

  async analyze(request: AnalysisRequest): Promise<PositionEval> {
    const { fen, limits, signal } = request;
    signal.throwIfAborted();
    const known = terminalEval(fen) ?? (await this.#cache.get(fen, limits.depth));
    signal.throwIfAborted();
    return known ?? this.#enqueue(request);
  }

  #enqueue(request: AnalysisRequest): Promise<PositionEval> {
    return new Promise((resolve, reject) => {
      const { fen, limits, signal } = request;
      const key = `${positionKey(fen)}|${limits.depth}`;
      const job: Job = this.#jobs.get(key) ?? { key, fen, limits, subscribers: new Set() };
      this.#jobs.set(key, job);

      const onAbort = () => {
        job.subscribers.delete(subscriber);
        reject(signal.reason);
        if (job.subscribers.size === 0) {
          this.#jobs.delete(key);
          if (this.#running?.job === job) this.#running.controller.abort();
        }
      };
      const subscriber: Subscriber = {
        request,
        resolve: (evaluation) => {
          signal.removeEventListener('abort', onAbort);
          resolve(evaluation);
        },
        reject: (reason) => {
          signal.removeEventListener('abort', onAbort);
          reject(reason);
        },
      };
      job.subscribers.add(subscriber);
      signal.addEventListener('abort', onAbort, { once: true });
      this.#schedule();
    });
  }

  #schedule(): void {
    let next: Job | null = null;
    for (const job of this.#jobs.values()) {
      if (!next || priorityOf(job) > priorityOf(next)) next = job;
    }
    if (!next) return;
    if (!this.#running) void this.#run(next);
    else if (
      this.#running.job.subscribers.size > 0 &&
      priorityOf(next) > priorityOf(this.#running.job)
    ) {
      this.#running.controller.abort();
    }
  }

  async #run(job: Job): Promise<void> {
    const controller = new AbortController();
    this.#running = { job, controller };
    try {
      const evaluation = await this.#search(job, controller.signal);
      void this.#cache.put(job.fen, job.limits.depth, evaluation);
      this.#settle(job, (s) => s.resolve(evaluation));
    } catch (error) {
      // Interrompue : le travail reste dans la file si quelqu'un l'attend encore.
      if (!controller.signal.aborted) this.#settle(job, (s) => s.reject(error));
    } finally {
      this.#running = null;
      this.#schedule();
    }
  }

  #settle(job: Job, notify: (subscriber: Subscriber) => void): void {
    if (this.#jobs.get(job.key) === job) this.#jobs.delete(job.key);
    for (const subscriber of job.subscribers) notify(subscriber);
  }

  async #search(job: Job, signal: AbortSignal): Promise<PositionEval> {
    if (!this.#engine || this.#engine.failed) this.#engine = this.#createEngine();
    const live = new Map<number, EngineLine>();
    let lastUpdate = 0;
    const result = await this.#engine.search({
      initialFen: job.fen,
      moves: [],
      limits: job.limits,
      options: { MultiPV: ANALYSIS.multiPv, Hash: ANALYSIS.hashMb },
      signal,
      onInfo: (line) => {
        live.set(line.multipv, line);
        const now = performance.now();
        if (line.depth < ANALYSIS.minLiveDepth || now - lastUpdate < ANALYSIS.liveIntervalMs) return;
        lastUpdate = now;
        const evaluation = toEvaluation([...live.values()].sort((a, b) => a.multipv - b.multipv));
        if (evaluation) for (const s of job.subscribers) s.request.onUpdate?.(evaluation);
      },
    });
    const evaluation = toEvaluation(result.lines);
    if (!evaluation) throw new Error('Le moteur n’a donné aucune évaluation');
    return evaluation;
  }
}

function toEvaluation(lines: readonly EngineLine[]): PositionEval | null {
  const best = lines[0];
  if (!best) return null;
  return {
    depth: best.depth,
    score: best.score,
    lines: lines.map(({ score, pv }) => ({ score, pv })),
  };
}

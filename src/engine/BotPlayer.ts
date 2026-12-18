import type { Level } from '../config/levels';
import { scoreToCp } from './score';
import type { Score } from './score';
import type { EngineOptions, SearchLimits, UciEngine } from './UciEngine';
import type { EngineLine } from './uciParser';

export interface BotPosition {
  initialFen: string;
  moves: readonly string[];
}

export interface Bot {
  newGame(): void;
  chooseMove(
    position: BotPosition,
    level: Level,
    remainingMs: number | null,
    signal: AbortSignal,
  ): Promise<string>;
  /** Évaluation à pleine force, du point de vue du camp au trait. */
  evaluate(position: BotPosition, signal: AbortSignal): Promise<Score>;
}

const CANDIDATES = 8;

export function engineOptions(level: Level): EngineOptions {
  return level.strength.kind === 'elo'
    ? { MultiPV: 1, 'Skill Level': 20, UCI_LimitStrength: true, UCI_Elo: level.strength.uciElo }
    : { MultiPV: CANDIDATES, 'Skill Level': level.strength.skill, UCI_LimitStrength: false };
}

/** Remplace parfois le coup du moteur par un coup inférieur, pour les petits niveaux. */
export function maybeMistake(
  bestMove: string,
  lines: readonly EngineLine[],
  level: Level,
  random: () => number,
): string {
  if (level.strength.kind !== 'skill' || random() >= level.strength.mistakeRate) return bestMove;
  const top = lines[0];
  if (!top) return bestMove;
  const floor = scoreToCp(top.score) - level.strength.maxLossCp;
  const worse = lines.slice(1).filter((l) => scoreToCp(l.score) >= floor && l.pv[0]);
  return worse[Math.floor(random() * worse.length)]?.pv[0] ?? bestMove;
}

/** Durée minimale d'un coup, pour que le robot paraisse humain. */
export function thinkingDelayMs(remainingMs: number | null, random: () => number): number {
  const delay = 450 + random() * 900;
  return remainingMs === null ? delay : Math.min(delay, remainingMs / 40);
}

export class BotPlayer implements Bot {
  #engine: UciEngine | null = null;
  readonly #createEngine: () => UciEngine;
  readonly #random: () => number;

  constructor(createEngine: () => UciEngine, random: () => number = Math.random) {
    this.#createEngine = createEngine;
    this.#random = random;
  }

  newGame(): void {
    this.#getEngine().newGame().catch(() => {});
  }

  async chooseMove(
    position: BotPosition,
    level: Level,
    remainingMs: number | null,
    signal: AbortSignal,
  ): Promise<string> {
    const limits: SearchLimits = { ...level.limit };
    if (remainingMs !== null && limits.movetimeMs !== undefined) {
      limits.movetimeMs = Math.max(20, Math.min(limits.movetimeMs, remainingMs / 40));
    }
    const [result] = await Promise.all([
      this.#getEngine().search({ ...position, limits, options: engineOptions(level), signal }),
      sleep(thinkingDelayMs(remainingMs, this.#random), signal),
    ]);
    if (!result.bestMove) throw new Error('Le moteur n’a proposé aucun coup');
    return maybeMistake(result.bestMove, result.lines, level, this.#random);
  }

  async evaluate(position: BotPosition, signal: AbortSignal): Promise<Score> {
    const result = await this.#getEngine().search({
      ...position,
      limits: { movetimeMs: 500 },
      options: { MultiPV: 1, 'Skill Level': 20, UCI_LimitStrength: false },
      signal,
    });
    const score = result.lines[0]?.score;
    if (!score) throw new Error('Le moteur n’a donné aucune évaluation');
    return score;
  }

  /** Recrée le moteur après une panne, pour que « Réessayer » fonctionne. */
  #getEngine(): UciEngine {
    if (!this.#engine || this.#engine.failed) this.#engine = this.#createEngine();
    return this.#engine;
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

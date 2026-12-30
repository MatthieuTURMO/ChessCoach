import type { EvalsByPosition, MoveClass } from '../analysis/classify';
import { classifyNode } from '../analysis/classify';
import { winPercent, winPercentFor } from '../analysis/evaluation';
import { REPORT } from '../config/report';
import { positionKey, turnOf } from '../domain/chess/position';
import type { Color } from '../domain/chess/position';
import { gameLine } from '../domain/tree/tree';
import type { GameTree } from '../domain/tree/types';
import { explainMove } from '../explain/heuristicProvider';
import type { Motif, Tactic, Theme } from '../explain/types';
import { gameAccuracy } from './accuracy';
import { moveTimes } from './time';
import type { MoveTime } from './time';

export const isError = (kind: MoveClass) =>
  kind === 'inaccuracy' || kind === 'mistake' || kind === 'blunder';
export const isSerious = (kind: MoveClass) => kind === 'mistake' || kind === 'blunder';

export interface MoveReport {
  color: Color;
  kind: MoveClass;
  winLoss: number;
  /** Probabilité de gain du joueur avant et après son coup. */
  winBefore: number;
  winAfter: number;
  bestUci: string;
  time: MoveTime | null;
  /** Les premiers choix du moteur se valaient. */
  simple: boolean;
  /** Pour les fautes : thème et motif principaux, et première explication. */
  theme?: Theme;
  motif?: Motif;
  /** null sans motif tactique ; absent des rapports antérieurs à la phase 10. */
  tactic?: Tactic['kind'] | null;
  text?: string;
}

export interface SideReport {
  accuracy: number | null;
  counts: Partial<Record<MoveClass, number>>;
}

/** Rapport d'une partie, enregistré et relu tel quel. `moves[i]` suit la partie jouée. */
export interface GameReport {
  id: string;
  createdAt: number;
  moves: MoveReport[];
  white: SideReport;
  black: SideReport;
}

/** Positions de la partie jouée, départ compris. */
export const reportFens = (tree: GameTree) => gameLine(tree).map((node) => node.fen);

/** null si une position n'est pas évaluée. */
export function buildReport(
  id: string,
  tree: GameTree,
  evals: EvalsByPosition,
  now: number,
): GameReport | null {
  const line = gameLine(tree);
  const positions = line.map((node) => evals[positionKey(node.fen)]);
  if (line.length < 2 || positions.some((evaluation) => !evaluation)) return null;
  const times = moveTimes(line, tree.headers['TimeControl']);

  const moves: MoveReport[] = [];
  for (const [index, node] of line.slice(1).entries()) {
    const parent = line[index]!;
    const before = positions[index]!;
    const after = positions[index + 1]!;
    const verdict = classifyNode(tree, node, evals);
    if (!verdict) return null;
    const color = turnOf(parent.fen);
    const grandParent = line[index - 1];
    const reason = isError(verdict.kind)
      ? explainMove({
          fenBefore: parent.fen, fenAfter: node.fen, uci: node.uci, before, after, verdict,
          previous: grandParent ? { fen: grandParent.fen, uci: parent.uci } : null,
          time: times[index],
        })
      : null;
    const last = before.lines[Math.min(2, before.lines.length - 1)];
    const first = before.lines[0]!;
    const main = reason?.reasons[0];
    moves.push({
      color,
      kind: verdict.kind,
      winLoss: verdict.winLoss,
      winBefore: winPercentFor(color, parent.fen, before.score),
      winAfter: winPercentFor(color, node.fen, after.score),
      bestUci: verdict.bestUci,
      time: times[index] ?? null,
      simple:
        before.lines.length === 1 ||
        (before.lines.length >= 3 &&
          winPercent(first.score) - winPercent(last!.score) <= REPORT.time.simpleGap),
      ...(reason && main && {
        theme: reason.theme, motif: main.motif, tactic: main.tactic ?? null, text: main.text,
      }),
    });
  }

  const wins = line.map((node, i) => winPercentFor('white', node.fen, positions[i]!.score));
  const side = (color: Color): SideReport => {
    const own = moves.flatMap((move, index) => (move.color === color ? [{ ...move, index }] : []));
    const counts: SideReport['counts'] = {};
    for (const { kind } of own) counts[kind] = (counts[kind] ?? 0) + 1;
    return { accuracy: gameAccuracy(wins, own), counts };
  };
  return { id, createdAt: now, moves, white: side('white'), black: side('black') };
}

/** Probabilité de gain des Blancs dans chaque position de la partie, départ compris. */
export function whiteWins({ moves }: GameReport): number[] {
  const forWhite = (color: Color, win: number) => (color === 'white' ? win : 100 - win);
  const first = moves[0];
  if (!first) return [];
  return [
    forWhite(first.color, first.winBefore),
    ...moves.map((move) => forWhite(move.color, move.winAfter)),
  ];
}

export type GameOutcome = 'win' | 'loss' | 'draw' | 'unknown';

export function outcomeFor(result: string | undefined, color: Color): GameOutcome {
  if (result === '1/2-1/2') return 'draw';
  if (result !== '1-0' && result !== '0-1') return 'unknown';
  return (result === '1-0') === (color === 'white') ? 'win' : 'loss';
}

export interface Moment {
  /** Indice dans `moves`. */
  index: number;
  kind: 'decisive' | 'missedWin' | 'error';
}

export interface Turning {
  moments: Moment[];
  /** Défaite alors que la position finale n'était pas perdue : temps ou abandon. */
  lostWhileFine: boolean;
}

/**
 * Où la partie a basculé pour `color`. Coup décisif : la plus grosse perte
 * depuis la dernière position encore tenable.
 */
export function turningPoints(report: GameReport, color: Color, outcome: GameOutcome): Turning {
  const { balanced, winning, escaped, max } = REPORT.moments;
  const own = report.moves.flatMap((move, index) =>
    move.color === color ? [{ ...move, index }] : [],
  );
  const last = report.moves.at(-1);
  const finalWin = last ? (last.color === color ? last.winAfter : 100 - last.winAfter) : 50;
  const lostWhileFine = outcome === 'loss' && finalWin >= balanced;

  const lastFine = own.findLastIndex((move) => move.winBefore >= balanced);
  let decisive: number | null = null;
  if (outcome === 'loss' && !lostWhileFine && lastFine >= 0) {
    const worst = own
      .slice(lastFine)
      .reduce((a, b) => (b.winLoss > a.winLoss ? b : a));
    if (worst.winLoss > 0) decisive = worst.index;
  }

  const moments = own.flatMap<Moment & { winLoss: number }>((move) => {
    const { index, winLoss } = move;
    if (index === decisive) return [{ index, winLoss, kind: 'decisive' }];
    const missed = outcome !== 'win' && move.winBefore >= winning && move.winAfter <= escaped;
    if (missed) return [{ index, winLoss, kind: 'missedWin' }];
    return isSerious(move.kind) ? [{ index, winLoss, kind: 'error' }] : [];
  });
  const rank = { decisive: 0, missedWin: 1, error: 2 };
  return {
    lostWhileFine,
    moments: moments
      .sort((a, b) => rank[a.kind] - rank[b.kind] || b.winLoss - a.winLoss)
      .slice(0, max)
      .sort((a, b) => a.index - b.index)
      .map(({ index, kind }) => ({ index, kind })),
  };
}

export interface TimeSummary {
  averageMs: number;
  opponentAverageMs: number | null;
  leftMs: number;
  /** Fautes sérieuses jouées trop vite, et total des fautes sérieuses. */
  rushedErrors: number[];
  errors: number;
  /** Premier coup joué en manque de temps, et fautes commises depuis. */
  troubleFrom: number | null;
  troubleErrors: number[];
  /** Longues réflexions sur des positions où plusieurs coups se valaient. */
  longOnSimple: number[];
}

/** null sans horloges. */
export function timeSummary(
  report: GameReport,
  color: Color,
  baseMs: number | null,
): TimeSummary | null {
  const timed = (side: Color) =>
    report.moves.flatMap((move, index) =>
      move.color === side && move.time ? [{ ...move, time: move.time, index }] : [],
    );
  const own = timed(color);
  const rival = timed(color === 'white' ? 'black' : 'white');
  if (own.length === 0 || baseMs === null) return null;
  const average = (moves: typeof own) =>
    moves.reduce((sum, { time }) => sum + time.spentMs, 0) / moves.length;
  const spent = own.map(({ time }) => time.spentMs).sort((a, b) => a - b);
  const median = spent[Math.floor(spent.length / 2)]!;
  const { share, medianFactor } = REPORT.time.long;
  const long = Math.max(baseMs * share, median * medianFactor);
  const errors = own.filter((move) => isSerious(move.kind));
  return {
    averageMs: average(own),
    opponentAverageMs: rival.length > 0 ? average(rival) : null,
    leftMs: own.at(-1)!.time.leftMs,
    errors: errors.length,
    rushedErrors: errors.filter((m) => m.time.rushed).map((m) => m.index),
    troubleFrom: own.find((m) => m.time.trouble)?.index ?? null,
    troubleErrors: errors.filter((m) => m.time.trouble).map((m) => m.index),
    longOnSimple: own.filter((m) => m.simple && m.time.spentMs >= long).map((m) => m.index),
  };
}

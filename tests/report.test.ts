import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PositionEval } from '../src/analysis/evaluation';
import { db } from '../src/db/database';
import { positionKey, turnOf } from '../src/domain/chess/position';
import { importPgn } from '../src/domain/pgn/importPgn';
import { gameLine } from '../src/domain/tree/tree';
import type { GameTree } from '../src/domain/tree/types';
import { gameAccuracy, moveAccuracy } from '../src/report/accuracy';
import { buildReport, outcomeFor, timeSummary, turningPoints, whiteWins } from '../src/report/report';
import type { GameReport, MoveReport } from '../src/report/report';
import { moveTimes, parseTimeControl } from '../src/report/time';
import { batchProgress, createReportStore } from '../src/stores/reportStore';
import type { Evaluator } from '../src/stores/reportStore';
import { formatSeconds, formatTimeControl } from '../src/ui/format';

const tree = (pgn: string): GameTree => importPgn(pgn).games[0]!;

/** Évaluations fictives : `cps[i]` vaut pour les Blancs dans la position i. */
function evalsFor(game: GameTree, cps: number[]): Record<string, PositionEval> {
  const line = gameLine(game);
  return Object.fromEntries(
    line.map((node, i) => {
      const sign = turnOf(node.fen) === 'white' ? 1 : -1;
      const score = { kind: 'cp' as const, value: sign * cps[i]! };
      // Le moteur préfère toujours un autre coup que celui joué.
      const uci = line[i + 1]?.uci === 'a2a3' ? 'b2b3' : turnOf(node.fen) === 'white' ? 'a2a3' : 'a7a6';
      return [positionKey(node.fen), { depth: 16, score, lines: [{ score, pv: [uci] }] }];
    }),
  );
}

describe('précision', () => {
  it('suit les formules de Lichess', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 1);
    expect(moveAccuracy(10)).toBeCloseTo(63.6, 0);
    expect(moveAccuracy(100)).toBe(0);
  });
  it('vaut 100 sans faute et baisse avec les pertes', () => {
    const wins = [50, 50, 50, 50, 50, 50];
    const clean = [0, 2, 4].map((index) => ({ index, winLoss: 0 }));
    expect(gameAccuracy(wins, clean)).toBeCloseTo(100, 0);
    const blunder = gameAccuracy([50, 50, 50, 50, 50, 10], [...clean.slice(0, 2), { index: 4, winLoss: 40 }])!;
    expect(blunder).toBeGreaterThan(20);
    expect(blunder).toBeLessThan(60);
    expect(gameAccuracy([50], [])).toBeNull();
  });
});

describe('temps par coup', () => {
  it('lit la cadence', () => {
    expect(parseTimeControl('60+1')).toEqual({ baseMs: 60_000, incrementMs: 1000 });
    expect(parseTimeControl('1/86400')).toBeNull();
    expect(parseTimeControl('-')).toBeNull();
    expect([formatTimeControl('180'), formatTimeControl('60+1'), formatTimeControl('1/259200')])
      .toEqual(['3+0', '1+1', '3 j']);
    expect([formatSeconds(800), formatSeconds(42_400), formatSeconds(125_000)])
      .toEqual(['0,8 s', '42 s', '2 min 05 s']);
  });
  it('déduit le temps dépensé, incrément compris', () => {
    const game = tree('1. e4 {[%clk 0:00:59.5]} e5 {[%clk 0:01:01]} 2. Nf3 {[%clk 0:00:50]} Nc6 {[%clk 0:00:04]} 3. Bc4 {[%clk 0:00:51]} Nf6 {[%clk 0:00:04.5]}');
    const times = moveTimes(gameLine(game), '60+1');
    expect(times.map((t) => t!.spentMs)).toEqual([1500, 0, 10_500, 58_000, 0, 500]);
    expect(times.map((t) => t!.trouble)).toEqual([false, false, false, false, false, true]);
    // Trop tôt dans la partie pour parler de précipitation.
    expect(times.some((t) => t!.rushed)).toBe(false);
    expect(moveTimes(gameLine(game), '1/86400').every((t) => t === null)).toBe(true);
    expect(moveTimes(gameLine(tree('1. e4 e5')), '60')).toEqual([null, null]);
  });
});

describe('rapport', () => {
  const game = tree('[White "A"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. h3 Nf6 0-1');
  it('classe chaque coup et compte par camp', () => {
    const report = buildReport('x', game, evalsFor(game, [0, 0, 0, 0, 0, -400, -400]), 1)!;
    expect(report.moves).toHaveLength(6);
    expect(report.moves[4]).toMatchObject({ color: 'white', kind: 'blunder', bestUci: 'a2a3' });
    expect(report.moves[4]!.text).toBeTruthy();
    expect(report.white.counts).toEqual({ excellent: 2, blunder: 1 });
    expect(report.black.accuracy!).toBeGreaterThan(report.white.accuracy!);
  });
  it('ramène la courbe au point de vue des Blancs', () => {
    const report = buildReport('x', game, evalsFor(game, [0, 0, 0, 0, 0, -400, -400]), 1)!;
    const wins = whiteWins(report);
    expect(wins).toHaveLength(gameLine(game).length);
    expect(wins.slice(0, 5).every((win) => win === 50)).toBe(true);
    expect(wins[5]).toBeCloseTo(18.7, 0);
    expect(wins[6]).toBeCloseTo(wins[5]!, 5);
    // Position construite avec le trait aux Noirs.
    const black = tree('[FEN "4k3/8/8/8/8/8/8/R3K3 b - - 0 1"]\n[SetUp "1"]\n\n1... Kd7 *');
    const start = whiteWins(buildReport('y', black, evalsFor(black, [500, 500]), 1)!);
    expect(start.every((win) => win > 80)).toBe(true);
  });
  it('refuse une partie incomplètement évaluée', () => {
    const evals = evalsFor(game, [0, 0, 0, 0, 0, 0, 0]);
    delete evals[positionKey(gameLine(game)[3]!.fen)];
    expect(buildReport('x', game, evals, 1)).toBeNull();
  });
  it('lit le résultat du point de vue d’un camp', () => {
    expect([outcomeFor('1-0', 'white'), outcomeFor('1-0', 'black'), outcomeFor('1/2-1/2', 'white'), outcomeFor('*', 'white')])
      .toEqual(['win', 'loss', 'draw', 'unknown']);
  });
});

describe('moments décisifs et temps', () => {
  /** Coups des Blancs : [probabilité avant, après, temps], l'adversaire ne change rien. */
  function reportOf(moves: [number, number, Partial<MoveReport>?][]): GameReport {
    const all = moves.flatMap<MoveReport>(([winBefore, winAfter, extra]) => {
      const winLoss = Math.max(0, winBefore - winAfter);
      const base = { bestUci: 'a2a3', time: null, simple: false };
      return [
        {
          ...base, color: 'white', winLoss, winBefore, winAfter,
          kind: winLoss >= 15 ? 'blunder' : winLoss >= 10 ? 'mistake' : 'good', ...extra,
        },
        { ...base, color: 'black', winLoss: 0, winBefore: 100 - winAfter, winAfter: 100 - winAfter, kind: 'best' },
      ];
    });
    return { id: 'x', createdAt: 0, moves: all, white: { accuracy: 0, counts: {} }, black: { accuracy: 0, counts: {} } };
  }

  it('trouve le dernier basculement, pas la première faute', () => {
    // Faute rattrapée, puis la vraie bascule au troisième coup, et une gaffe déjà perdue.
    const report = reportOf([[50, 30], [60, 60], [55, 20], [20, 2]]);
    expect(turningPoints(report, 'white', 'loss')).toEqual({
      lostWhileFine: false,
      moments: [{ index: 0, kind: 'error' }, { index: 4, kind: 'decisive' }, { index: 6, kind: 'error' }],
    });
  });
  it('reconnaît une lente dégradation', () => {
    const report = reportOf([[50, 46], [46, 40], [40, 31], [31, 24]]);
    expect(turningPoints(report, 'white', 'loss').moments).toEqual([{ index: 4, kind: 'decisive' }]);
  });
  it('signale un gain laissé échapper et une défaite au temps', () => {
    const drawn = reportOf([[90, 50], [50, 50]]);
    expect(turningPoints(drawn, 'white', 'draw').moments).toEqual([{ index: 0, kind: 'missedWin' }]);
    expect(turningPoints(reportOf([[50, 50], [60, 60]]), 'white', 'loss')).toEqual({ lostWhileFine: true, moments: [] });
  });
  it('résume la gestion du temps', () => {
    const time = (spentMs: number, leftMs: number, flags = {}) => ({ spentMs, leftMs, rushed: false, trouble: false, ...flags });
    const report = reportOf([
      [50, 50, { time: time(2000, 178_000) }],
      [50, 50, { time: time(40_000, 138_000), simple: true }],
      [50, 20, { time: time(500, 137_500, { rushed: true }) }],
      [20, 5, { time: time(3000, 10_000, { trouble: true }) }],
    ]);
    expect(timeSummary(report, 'white', 180_000)).toEqual({
      averageMs: 11_375, opponentAverageMs: null, leftMs: 10_000, errors: 2,
      rushedErrors: [4], troubleFrom: 6, troubleErrors: [6], longOnSimple: [2],
    });
    expect(timeSummary(report, 'black', 180_000)).toBeNull();
  });
});

describe('file d’analyses de parties', () => {
  const game = tree('1. e4 e5 2. Nf3 Nc6 *');
  const evaluation = (fen: string): PositionEval => {
    const score = { kind: 'cp' as const, value: 0 };
    return { depth: 16, score, lines: [{ score, pv: [turnOf(fen) === 'white' ? 'a2a3' : 'a7a6'] }] };
  };
  beforeEach(() => db.reports.clear());

  it('analyse en parallèle, une partie après l’autre, puis libère les moteurs', async () => {
    let active = 0;
    let peak = 0;
    const dispose = vi.fn();
    const evaluators = (): Evaluator[] =>
      [0, 1].map(() => ({
        async evaluate(fen) {
          peak = Math.max(peak, ++active);
          await new Promise((r) => setTimeout(r));
          active--;
          return evaluation(fen);
        },
        dispose,
      }));
    const store = createReportStore(evaluators, () => 7);
    const load = vi.fn(async () => game);
    store.getState().enqueue('a', load);
    store.getState().enqueue('b', load);
    store.getState().enqueue('a', load);
    expect(store.getState().jobs.map((j) => [j.id, j.status])).toEqual([['a', 'running'], ['b', 'queued']]);
    await vi.waitFor(() => expect(dispose).toHaveBeenCalledTimes(2));
    expect(store.getState().jobs).toEqual([]);
    expect(peak).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
    expect((await db.reports.toArray()).map((r) => [r.id, r.createdAt, r.moves.length])).toEqual([['a', 7, 4], ['b', 7, 4]]);
  });
  it('s’annule, et un échec n’empêche pas la partie suivante', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Les évaluations attendent l'annulation de la première partie : sinon, sur une machine
    // rapide, elle se termine entre deux vérifications de vi.waitFor.
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    const evaluators = (): Evaluator[] => [{
      evaluate: (fen, signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
          void released.then(() => setTimeout(() => resolve(evaluation(fen)), 5));
        }),
      dispose() {},
    }];
    const store = createReportStore(evaluators);
    store.getState().enqueue('annulée', async () => game);
    store.getState().enqueue('illisible', async () => { throw new Error('x'); });
    store.getState().enqueue('retirée', async () => game);
    store.getState().enqueue('bonne', async () => game);
    store.getState().cancel('retirée');
    await vi.waitFor(() => expect(store.getState().jobs[0]?.total).toBe(5));
    store.getState().cancel('annulée');
    release();
    await vi.waitFor(async () => expect(await db.reports.count()).toBe(1));
    await vi.waitFor(() => expect(store.getState().jobs.map((j) => [j.id, j.status])).toEqual([['illisible', 'failed']]));
    expect((await db.reports.toArray())[0]!.id).toBe('bonne');
  });
  it('suit un lot, l’annule en entier et garde ce qui est déjà analysé', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let block = false;
    const evaluators = (): Evaluator[] => [{
      evaluate: (fen, signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
          if (!block) resolve(evaluation(fen));
        }),
      dispose() {},
    }];
    const store = createReportStore(evaluators);
    const progress = () => batchProgress(store.getState());
    const load = async () => game;
    expect(progress()).toBeNull();
    store.getState().enqueue('hors lot', load);
    store.getState().enqueueBatch([
      { id: 'a', load },
      { id: 'illisible', load: async () => { throw new Error('x'); } },
      { id: 'b', load: async () => { block = true; return game; } },
      { id: 'c', load },
    ]);
    store.getState().enqueueBatch([{ id: 'd', load }]);
    expect(progress()).toEqual({ total: 5, finished: 0, failed: 0, ratio: 0 });
    await vi.waitFor(() => expect(progress()).toMatchObject({ total: 5, finished: 2, failed: 1 }));
    await vi.waitFor(() => expect(store.getState().jobs.find((j) => j.id === 'b')?.total).toBe(5));
    store.getState().cancelBatch();
    await vi.waitFor(() => expect(store.getState().jobs.map((j) => j.id)).toEqual(['illisible']));
    expect(progress()).toEqual({ total: 2, finished: 2, failed: 1, ratio: 1 });
    expect((await db.reports.toArray()).map((r) => r.id).sort()).toEqual(['a', 'hors lot']);
    // Un nouveau lot remplace celui qui est terminé.
    block = false;
    store.getState().enqueueBatch([{ id: 'e', load }]);
    await vi.waitFor(() => expect(progress()).toEqual({ total: 1, finished: 1, failed: 0, ratio: 1 }));
  });
});

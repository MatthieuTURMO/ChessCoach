import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalysisQueue } from '../src/analysis/AnalysisQueue';
import type { PositionEval } from '../src/analysis/evaluation';
import { db } from '../src/db/database';
import { dexieEvalCache } from '../src/db/evalCache';
import type { EvalCache } from '../src/db/evalCache';
import { INITIAL_FEN, playUci } from '../src/domain/chess/position';
import { UciEngine } from '../src/engine/UciEngine';
import type { EngineTransport } from '../src/engine/UciEngine';

const A = INITIAL_FEN;
const B = playUci(A, 'e2e4')!.fen;
const limits = { depth: 16, movetimeMs: 1000 };
const noCache: EvalCache = { get: async () => null, put: async () => {} };

/** Moteur factice : `stop` provoque un bestmove, comme le vrai. */
function setup(cache: EvalCache = noCache) {
  const searches: string[] = [];
  const transports: EngineTransport[] = [];
  const queue = new AnalysisQueue(() => {
    const transport: EngineTransport = {
      onLine: () => {}, onError: () => {}, terminate: () => {},
      send(command) {
        const answer = (line: string) => queueMicrotask(() => transport.onLine(line));
        if (command === 'uci') answer('uciok');
        if (command === 'isready') answer('readyok');
        if (command === 'stop') answer('bestmove a2a3');
        if (command.startsWith('position')) searches.push(command.replace('position fen ', ''));
      },
    };
    transports.push(transport);
    return new UciEngine(transport);
  }, cache);
  const info = (cp: number, depth = 16) =>
    transports.at(-1)!.onLine(`info depth ${depth} multipv 1 score cp ${cp} nodes 1 pv e2e4`);
  const finish = (cp: number) => {
    info(cp);
    transports.at(-1)!.onLine('bestmove e2e4');
  };
  const analyze = (fen: string, priority: number, signal = new AbortController().signal, onUpdate?: (e: PositionEval) => void) =>
    queue.analyze({ fen, priority, limits, signal, onUpdate });
  const started = (n: number) => vi.waitFor(() => expect(searches).toHaveLength(n));
  return { analyze, searches, started, finish, info, transports };
}

describe('file d’analyses', () => {
  it('interrompt une analyse de fond pour la position affichée, puis la reprend', async () => {
    const q = setup();
    const background = q.analyze(A, 1);
    await q.started(1);
    const displayed = q.analyze(B, 2);
    await q.started(2);
    expect(q.searches).toEqual([A, B]);
    q.finish(-30);
    expect((await displayed).score).toEqual({ kind: 'cp', value: -30 });
    await q.started(3);
    expect(q.searches[2]).toBe(A);
    q.finish(20);
    expect((await background).score).toEqual({ kind: 'cp', value: 20 });
  });
  it('partage une recherche et ne l’arrête que si plus personne ne l’attend', async () => {
    const q = setup();
    const first = new AbortController();
    const one = q.analyze(A, 1, first.signal);
    const rejected = expect(one).rejects.toThrow();
    const two = q.analyze(A, 1);
    await q.started(1);
    first.abort();
    await rejected;
    q.finish(10);
    expect((await two).depth).toBe(16);
    expect(q.searches).toHaveLength(1);
  });
  it('passe à la suite quand la recherche en cours est annulée', async () => {
    const q = setup();
    const abort = new AbortController();
    const rejected = expect(q.analyze(A, 2, abort.signal)).rejects.toThrow();
    await q.started(1);
    const next = q.analyze(B, 1);
    abort.abort();
    await rejected;
    await q.started(2);
    q.finish(5);
    expect((await next).score).toEqual({ kind: 'cp', value: 5 });
  });
  it('transmet les évaluations provisoires assez profondes', async () => {
    const q = setup();
    const updates: number[] = [];
    const result = q.analyze(A, 1, undefined, (e) => updates.push(e.depth));
    await q.started(1);
    q.info(10, 3);
    q.info(10, 12);
    q.finish(10);
    await result;
    expect(updates).toEqual([12]);
  });
  it('signale une panne, puis repart avec un nouveau moteur', async () => {
    const q = setup();
    const rejected = expect(q.analyze(A, 1)).rejects.toThrow('panne');
    await q.started(1);
    q.transports[0]!.onError(new Error('panne'));
    await rejected;
    const retry = q.analyze(A, 1);
    await q.started(2);
    q.finish(1);
    await retry;
    expect(q.transports).toHaveLength(2);
  });
});

describe('cache IndexedDB', () => {
  beforeEach(() => db.evals.clear());

  it('évite de refaire une analyse, y compris après transposition', async () => {
    const q = setup(dexieEvalCache);
    const first = q.analyze(A, 1);
    await q.started(1);
    q.finish(25);
    await first;
    await vi.waitFor(async () => expect(await db.evals.count()).toBe(1));
    const otherCounters = A.replace('0 1', '4 3');
    expect((await q.analyze(otherCounters, 1)).score).toEqual({ kind: 'cp', value: 25 });
    expect(q.searches).toHaveLength(1);
  });
  it('garde l’analyse la plus profonde', async () => {
    const evaluation = (depth: number): PositionEval => ({ depth, score: { kind: 'cp', value: depth }, lines: [] });
    await dexieEvalCache.put(A, 18, evaluation(18));
    await dexieEvalCache.put(A, 16, evaluation(16));
    expect((await dexieEvalCache.get(A, 16))?.depth).toBe(18);
    expect(await dexieEvalCache.get(A, 20)).toBeNull();
  });
});

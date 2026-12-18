import { describe, expect, it, vi } from 'vitest';
import { LEVELS, levelById } from '../src/config/levels';
import { BotPlayer, engineOptions, maybeMistake, thinkingDelayMs } from '../src/engine/BotPlayer';
import { scoreToCp } from '../src/engine/score';
import { UciEngine } from '../src/engine/UciEngine';
import type { EngineTransport } from '../src/engine/UciEngine';
import { parseBestMove, parseInfo } from '../src/engine/uciParser';
import type { EngineLine } from '../src/engine/uciParser';

/** Moteur factice : répond au protocole, mais ne donne bestmove que sur demande. */
function fakeTransport() {
  const sent: string[] = [];
  const transport: EngineTransport = {
    onLine: () => {},
    onError: () => {},
    terminate: () => {},
    send(command) {
      sent.push(command);
      if (command === 'uci') queueMicrotask(() => transport.onLine('uciok'));
      if (command === 'isready') queueMicrotask(() => transport.onLine('readyok'));
    },
  };
  return { transport, sent };
}
const FEN = '7k/8/6K1/8/8/8/8/R7 w - - 0 1';
const request = (moves: string[], signal?: AbortSignal) => ({
  initialFen: FEN, moves, limits: { depth: 5 }, signal,
});
const gos = (sent: string[]) => sent.filter((c) => c.startsWith('go')).length;

describe('lecture UCI', () => {
  it('lit une évaluation', () => {
    expect(
      parseInfo('info depth 12 seldepth 16 multipv 2 score cp -17 nodes 110 nps 9 pv d2d3 f8e7'),
    ).toEqual({
      depth: 12, multipv: 2, score: { kind: 'cp', value: -17 }, nodes: 110, pv: ['d2d3', 'f8e7'],
    });
    expect(parseInfo('info depth 3 score mate -2 pv a1a2')?.score).toEqual({ kind: 'mate', value: -2 });
  });
  it('ignore les lignes inexploitables', () => {
    for (const line of [
      'info string NNUE', 'info depth 5 currmove e2e4', 'readyok', 'info depth 0 score mate 0',
      'info depth 9 score cp 30 lowerbound nodes 4 pv e2e4',
    ]) {
      expect(parseInfo(line)).toBeNull();
    }
  });
  it('lit bestmove', () => {
    expect(parseBestMove('bestmove e7e8q ponder a1a2')).toBe('e7e8q');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info depth 1')).toBeUndefined();
  });
  it('ordonne les mats et les centipions', () => {
    const values = (
      [['mate', 1], ['mate', 5], ['cp', 900], ['cp', -900], ['mate', -5], ['mate', -1]] as const
    ).map(([kind, value]) => scoreToCp({ kind, value }));
    expect(values).toEqual(values.toSorted((a, b) => b - a));
  });
});

describe('UciEngine', () => {
  it('n’attribue jamais un bestmove tardif à la recherche suivante', async () => {
    const { transport, sent } = fakeTransport();
    const engine = new UciEngine(transport);
    const abort = new AbortController();
    const rejected = expect(engine.search(request(['a1a2'], abort.signal))).rejects.toThrow();
    await vi.waitFor(() => expect(gos(sent)).toBe(1));
    abort.abort();
    const second = engine.search(request(['a1a3']));
    expect(sent.at(-1)).toBe('stop');
    await new Promise((resolve) => setTimeout(resolve));
    expect(gos(sent)).toBe(1);
    transport.onLine('bestmove h8g8');
    await rejected;
    await vi.waitFor(() => expect(gos(sent)).toBe(2));
    transport.onLine('info depth 5 score cp 12 nodes 1 pv a3a4');
    transport.onLine('bestmove a3a4');
    expect(await second).toMatchObject({ bestMove: 'a3a4', lines: [{ depth: 5 }] });
    expect(sent).toContain(`position fen ${FEN} moves a1a3`);
  });
  it('n’envoie rien pour une recherche annulée avant son tour', async () => {
    const { transport, sent } = fakeTransport();
    const engine = new UciEngine(transport);
    await expect(engine.search(request([], AbortSignal.abort()))).rejects.toThrow();
    expect(gos(sent)).toBe(0);
  });
  it('n’envoie que les options modifiées', async () => {
    const { transport, sent } = fakeTransport();
    const engine = new UciEngine(transport);
    for (const skill of [3, 3, 4]) {
      const before = gos(sent);
      const search = engine.search({ ...request([]), options: { 'Skill Level': skill } });
      await vi.waitFor(() => expect(gos(sent)).toBe(before + 1));
      transport.onLine('bestmove a1a2');
      await search;
    }
    expect(sent.filter((c) => c.startsWith('setoption'))).toEqual([
      'setoption name Skill Level value 3',
      'setoption name Skill Level value 4',
    ]);
  });
  it('rejette tout après une panne, et le robot recrée un moteur', async () => {
    const fakes = [fakeTransport(), fakeTransport()];
    let created = 0;
    const bot = new BotPlayer(() => new UciEngine(fakes[created++]!.transport));
    const evaluate = () => bot.evaluate({ initialFen: FEN, moves: [] }, new AbortController().signal);
    const rejected = expect(evaluate()).rejects.toThrow('panne');
    await vi.waitFor(() => expect(gos(fakes[0]!.sent)).toBe(1));
    fakes[0]!.transport.onError(new Error('panne'));
    await rejected;
    const second = evaluate();
    await vi.waitFor(() => expect(gos(fakes[1]!.sent)).toBe(1));
    fakes[1]!.transport.onLine('info depth 5 score mate 1 nodes 1 pv a1a8');
    fakes[1]!.transport.onLine('bestmove a1a8');
    expect(await second).toEqual({ kind: 'mate', value: 1 });
  });
});

describe('niveaux', () => {
  it('sont croissants et dans les plages de Stockfish', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const elos = LEVELS.map((l) => l.elo);
    expect(elos).toEqual(elos.toSorted((a, b) => a - b));
    for (const { strength } of LEVELS) {
      const [value, min, max] =
        strength.kind === 'elo' ? [strength.uciElo, 1320, 3190] : [strength.skill, 0, 20];
      expect(value).toBeGreaterThanOrEqual(min);
      expect(value).toBeLessThanOrEqual(max);
    }
    expect(engineOptions(levelById(8))).toMatchObject({ UCI_LimitStrength: true, UCI_Elo: 2000 });
    expect(engineOptions(levelById(1))).toMatchObject({ UCI_LimitStrength: false, 'Skill Level': 0 });
  });
  it('borne les erreurs volontaires', () => {
    const line = (move: string, cp: number, multipv: number): EngineLine => ({
      depth: 1, multipv, nodes: 1, pv: [move], score: { kind: 'cp', value: cp },
    });
    const lines = [line('a', 50, 1), line('b', -100, 2), line('c', -5000, 3)];
    expect(maybeMistake('a', lines, levelById(1), () => 0)).toBe('b');
    expect(maybeMistake('a', lines, levelById(1), () => 0.44)).toBe('b');
    expect(maybeMistake('a', lines, levelById(1), () => 0.9)).toBe('a');
    expect(maybeMistake('a', lines, levelById(8), () => 0)).toBe('a');
    expect(maybeMistake('a', lines.slice(0, 1), levelById(1), () => 0)).toBe('a');
  });
  it('joue plus vite en manque de temps', () => {
    expect(thinkingDelayMs(null, () => 0)).toBe(450);
    expect(thinkingDelayMs(4000, () => 1)).toBe(100);
  });
});

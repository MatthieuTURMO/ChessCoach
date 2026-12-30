import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PositionEval } from '../src/analysis/evaluation';
import { parseMonth } from '../src/chesscom/parse';
import { db } from '../src/db/database';
import type { SavedGame } from '../src/db/database';
import { dexieEvalCache } from '../src/db/evalCache';
import { createClock } from '../src/domain/clock/clock';
import { INITIAL_FEN, playUci } from '../src/domain/chess/position';
import { importPgn } from '../src/domain/pgn/importPgn';
import {
  accuracyHistory, blundersOf, errorThemes, openingStats, paceOf, recurringErrors,
} from '../src/progress/progress';
import type { AnalyzedGame, Blunder } from '../src/progress/progress';
import { buildReport, reportFens } from '../src/report/report';
import type { GameReport, MoveReport } from '../src/report/report';
import { createExerciseStore } from '../src/stores/exerciseStore';
import { loadAnalyzedGames, prepareProgress } from '../src/stores/progressStore';
import { rawGame } from './fixtures/chesscom';

const move = (change: Partial<MoveReport> = {}): MoveReport => ({
  color: 'white', kind: 'blunder', winLoss: 20, winBefore: 50, winAfter: 30, bestUci: 'a2a3',
  time: null, simple: false, ...change,
});
const report = (id: string, moves: MoveReport[] = [], accuracy: number | null = 80): GameReport => ({
  id, createdAt: 0, moves, white: { accuracy, counts: {} }, black: { accuracy: 10, counts: {} },
});
const day = (month: number, date: number) => new Date(2026, month - 1, date, 12).getTime();
const game = (id: string, change: Partial<AnalyzedGame> = {}): AnalyzedGame => ({
  id, playedAt: day(3, 4), color: 'white', outcome: 'win', pace: 'blitz', opening: null,
  report: report(id), ...change,
});
const hanging = { theme: 'tactics', motif: 'materialLost', tactic: 'hanging' } as const;

describe('statistiques', () => {
  it('range les cadences du robot comme Chess.com', () => {
    const pace = (minutes: number, seconds: number) =>
      paceOf({ initialMs: minutes * 60_000, incrementMs: seconds * 1000 });
    expect([pace(1, 0), pace(5, 0), pace(10, 0), pace(5, 10), paceOf(null)])
      .toEqual(['bullet', 'blitz', 'rapid', 'rapid', 'untimed']);
  });

  it('moyenne la précision du joueur par semaine, du lundi au dimanche', () => {
    const history = accuracyHistory([
      game('c', { playedAt: day(3, 9), report: report('c', [], 60) }), // lundi suivant
      game('a', { playedAt: day(3, 2), report: report('a', [], 70) }), // lundi
      game('b', { playedAt: day(3, 8), report: report('b', [], 90) }), // dimanche
      game('d', { report: report('d', [], null) }),
    ]);
    expect(history.unit).toBe('week');
    expect(history.average).toBeCloseTo(73.33, 1);
    expect(history.points.map(({ start, accuracy, games }) => [new Date(start).getDate(), accuracy, games]))
      .toEqual([[2, 80, 2], [9, 60, 1]]);
  });
  it('passe au mois sur un long historique', () => {
    const history = accuracyHistory([game('a', { playedAt: day(1, 20) }), game('b', { playedAt: day(11, 3) })]);
    expect(history.unit).toBe('month');
    expect(history.points.map(({ start }) => new Date(start).getMonth())).toEqual([0, 10]);
    expect(accuracyHistory([])).toEqual({ unit: 'week', average: null, points: [] });
  });

  it('répartit les fautes sérieuses du joueur, le temps seulement faute de mieux', () => {
    const time = { spentMs: 500, leftMs: 9000, rushed: true, trouble: false };
    expect(errorThemes([game('a', {
      report: report('a', [
        move({ ...hanging, time }), move({ ...hanging, kind: 'mistake' }),
        move({ ...hanging, kind: 'inaccuracy' }), move({ ...hanging, color: 'black' }),
        move({ theme: 'positional', motif: 'unclear', time }),
        move({ theme: 'positional', motif: 'unclear' }),
      ]),
    })])).toEqual([
      { theme: 'tactics', count: 2 }, { theme: 'time', count: 1 }, { theme: 'unclear', count: 1 },
    ]);
  });

  it('regroupe les ouvertures par famille et par couleur', () => {
    const opening = 'Sicilian Defense: Najdorf Variation';
    expect(openingStats([
      game('a', { opening }), game('b', { opening: 'Sicilian Defense', outcome: 'draw' }),
      game('c', { opening, color: 'black', outcome: 'loss' }), game('d'),
    ])).toEqual([
      { name: 'Sicilian Defense', color: 'white', games: 2, wins: 1, draws: 1, losses: 0, score: 75 },
      { name: 'Sicilian Defense', color: 'black', games: 1, wins: 0, draws: 0, losses: 1, score: 0 },
    ]);
  });

  it('ne signale une erreur récurrente que si elle touche assez de parties', () => {
    const faulty = (id: string, count: number, pace: AnalyzedGame['pace'] = 'blitz') =>
      game(id, { pace, report: report(id, Array.from({ length: count }, () => move(hanging))) });
    expect(recurringErrors([
      faulty('a', 2), faulty('b', 1), faulty('c', 1), game('d'),
      // Beaucoup de fautes, mais dans une seule partie.
      faulty('e', 9, 'rapid'),
    ])).toEqual([{ habit: 'hanging', pace: 'blitz', errors: 4, games: 3, total: 4 }]);
    const rare = Array.from({ length: 20 }, (_, i) => game(`x${i}`));
    expect(recurringErrors([...rare, faulty('a', 1), faulty('b', 1), faulty('c', 1)])).toEqual([]);
  });

  it('ne garde que les gaffes du joueur', () => {
    const moves = [move({ text: 'Raison' }), move({ color: 'black' }), move({ kind: 'mistake' })];
    expect(blundersOf([game('a', { report: report('a', moves) })]))
      .toEqual([{ gameId: 'a', index: 0, playedAt: day(3, 4), text: 'Raison' }]);
  });
});

/** 2. Dh5 laisse la dame en prise sur 2… Cxh5. */
const PGN = '[White "Moi"]\n[Black "Robot"]\n[Result "0-1"]\n\n1. e4 Nf6 2. Qh5 Nxh5 0-1';
const tree = importPgn(PGN).games[0]!;
const fens = reportFens(tree);
const evaluation = (value: number, ...pvs: string[][]): PositionEval => {
  const score = { kind: 'cp' as const, value };
  return { depth: 16, score, lines: pvs.map((pv) => ({ score, pv })) };
};
const EVALS = [
  evaluation(30, ['e2e4']), evaluation(-30, ['g8f6']), evaluation(30, ['b1c3'], ['e4e5']),
  evaluation(900, ['f6h5']), evaluation(-900, ['b1c3']),
];

describe('parties analysées', () => {
  const saved = (id: string, change: Partial<SavedGame> = {}): SavedGame => ({
    id, kind: 'bot', createdAt: 5, updatedAt: 9, tree, currentId: 'root', orientation: 'white',
    game: {
      mode: 'normal', playerColor: 'white', levelId: 1, drawDeclinedPly: null,
      clock: createClock({ initialMs: 300_000, incrementMs: 0 }),
      result: { winner: 'black', reason: 'resign' },
    },
    ...change,
  });
  beforeEach(() => Promise.all(db.tables.map((table) => table.clear())));

  it('réunit robot et Chess.com, sans les PGN importés ni les autres joueurs', async () => {
    const { games } = parseMonth({ games: [rawGame({ id: 10001 })] }, 'moijoueur', '2026/09');
    await db.chesscomGames.bulkPut(games.map((entry) => entry.game));
    await db.chesscomOpenings.put({ id: 'chesscom:uuid-10001', eco: 'B20', name: 'Sicilian Defense' });
    await db.games.bulkPut([saved('robot'), saved('import', { kind: 'import', game: null })]);
    await db.reports.bulkPut(['chesscom:uuid-10001', 'robot', 'import', 'absente'].map((id) => report(id)));
    const loaded = await loadAnalyzedGames('moijoueur', null);
    expect(loaded.map(({ report: _, ...rest }) => rest)).toEqual([
      {
        id: 'chesscom:uuid-10001', playedAt: 1_790_000_000_000, color: 'white', outcome: 'win',
        pace: 'blitz', opening: 'Sicilian Defense',
      },
      { id: 'robot', playedAt: 5, color: 'white', outcome: 'loss', pace: 'blitz', opening: null },
    ]);
    expect((await loadAnalyzedGames(null, null)).map(({ id }) => id)).toEqual(['robot']);
    expect((await loadAnalyzedGames('autre', null)).map(({ id }) => id)).toEqual(['robot']);
  });

  it('complète les anciens rapports sans changer leurs verdicts', async () => {
    await db.games.bulkPut([saved('ancien'), saved('sans-cache', { tree: importPgn('1. a4 e5').games[0]! })]);
    const evals = Object.fromEntries(fens.map((fen, i) => [fen.split(' ').slice(0, 4).join(' '), EVALS[i]!]));
    const complete = buildReport('ancien', tree, evals, 1)!;
    expect(complete.moves[2]).toMatchObject({ kind: 'blunder', motif: 'materialLost', tactic: 'hanging' });
    const { tactic: _, ...old } = complete.moves[2]!;
    const moves = complete.moves.map((m, i) => (i === 2 ? { ...old, winLoss: 42 } : m));
    await db.reports.bulkPut([{ ...complete, moves }, { ...complete, id: 'sans-cache', moves }]);
    await Promise.all(fens.map((fen, i) => dexieEvalCache.put(fen, 16, EVALS[i]!)));
    await prepareProgress(null);
    expect((await db.reports.get('ancien'))!.moves[2]).toEqual({ ...complete.moves[2], winLoss: 42 });
    expect((await db.reports.get('sans-cache'))!.moves[2]!.tactic).toBeUndefined();
  });
});

describe('exercices', () => {
  const exercise: Blunder = { gameId: 'x', index: 2, playedAt: 0 };
  const after = (uci: string) => playUci(fens[2]!, uci)!.fen;
  /** Du point de vue des Noirs, au trait après l'essai. */
  const scores: Record<string, PositionEval> = {
    [fens[2]!]: EVALS[2]!,
    [after('e4e5')]: evaluation(-20, ['f6d5']),
    [after('d1h5')]: EVALS[3]!,
  };
  function setup(evaluate = vi.fn(async (fen: string) => scores[fen]!)) {
    const dispose = vi.fn();
    const store = createExerciseStore(() => ({ evaluate, dispose }), async () => tree);
    return { store, evaluate, dispose };
  }
  const ready = (store: ReturnType<typeof setup>['store']) =>
    vi.waitFor(() => expect(store.getState().status).toBe('ready'));

  it('refuse la gaffe, puis accepte le meilleur coup', async () => {
    const { store, dispose } = setup();
    store.getState().start([exercise]);
    await ready(store);
    expect(store.getState().position!.fen).toBe(fens[2]);
    expect(store.getState().played!.san).toBe('Qh5');
    await store.getState().play('d1h5');
    expect(store.getState()).toMatchObject({ status: 'wrong', best: null, attempt: { san: 'Qh5' } });
    expect(store.getState().attempt!.winLoss).toBeGreaterThan(15);
    await store.getState().play('b1c3');
    expect(store.getState()).toMatchObject({ status: 'solved', best: { san: 'Nc3' } });
    store.getState().next();
    expect(store.getState().status).toBe('done');
    store.getState().stop();
    expect(dispose).toHaveBeenCalledOnce();
  });
  it('accepte un autre bon coup, et ignore un coup illégal', async () => {
    const { store } = setup();
    store.getState().start([exercise]);
    await ready(store);
    await store.getState().play('e1e8');
    expect(store.getState().status).toBe('ready');
    await store.getState().play('e4e5');
    expect(store.getState()).toMatchObject({ status: 'solved', attempt: { san: 'e5' }, best: { san: 'Nc3' } });
  });
  it('montre la solution', async () => {
    const { store } = setup();
    store.getState().start([exercise]);
    await ready(store);
    await store.getState().reveal();
    expect(store.getState()).toMatchObject({ status: 'revealed', attempt: null, best: { uci: 'b1c3' } });
  });
  it('signale un échec, puis permet de réessayer ; une vérification abandonnée ne change rien', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let finish!: (value: PositionEval) => void;
    const evaluate = vi.fn(async (fen: string) => scores[fen]!)
      .mockRejectedValueOnce(new Error('moteur'))
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { store } = setup(evaluate);
    store.getState().start([exercise, exercise]);
    await ready(store);
    await store.getState().play('b1c3');
    expect(store.getState().status).toBe('failed');
    store.getState().retry();
    await ready(store);
    const pending = store.getState().play('b1c3');
    store.getState().next();
    finish(EVALS[2]!);
    await pending;
    await ready(store);
    expect(store.getState()).toMatchObject({ index: 1, attempt: null });
  });
  it('part de la position initiale si la gaffe est le premier coup', async () => {
    const { store } = setup();
    store.getState().start([{ ...exercise, index: 0 }]);
    await ready(store);
    expect(store.getState().position).toMatchObject({ fen: INITIAL_FEN, uci: '' });
  });
});

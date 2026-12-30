import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChesscomApi } from '../src/chesscom/api';
import type { ChesscomApi } from '../src/chesscom/api';
import { NO_FILTERS, filterGames, nextToAnalyze } from '../src/chesscom/filter';
import {
  gameIdFromLink, isMonthSettled, isUsername, openingFromUrl, parseArchives, parseMonth,
} from '../src/chesscom/parse';
import { CHESSCOM } from '../src/config/chesscom';
import { db } from '../src/db/database';
import { gameLine } from '../src/domain/tree/tree';
import { useBoardStore } from '../src/stores/boardStore';
import { chesscomTree, createChesscomStore, openChesscomGame } from '../src/stores/chesscomStore';
import { archives, rawGame } from './fixtures/chesscom';

const DAY = 24 * 3600 * 1000;
const signal = () => new AbortController().signal;

describe('lecture des réponses', () => {
  it('liste les mois, du plus récent au plus ancien', () => {
    expect(parseArchives(archives('2025/12', '2026/02', '2026/01'))).toEqual([
      '2026/02', '2026/01', '2025/12',
    ]);
    expect(() => parseArchives({ message: 'oups' })).toThrow();
  });
  it('lit une partie du point de vue du joueur', () => {
    const { games, ignored } = parseMonth(
      {
        games: [
          rawGame({ id: 10001 }),
          rawGame({ id: 10002, white: 'x', black: 'MOIJOUEUR', results: ['win', 'timeout'] }),
          rawGame({ id: 10003, results: ['repetition', 'repetition'], eco: null }),
          rawGame({ id: 10004, rules: 'chess960' }),
          { url: 'incomplète' },
        ],
      },
      'MoiJoueur', '2026/09',
    );
    expect(ignored).toBe(2);
    expect(games.map(({ game }) => [game.color, game.outcome, game.opening])).toEqual([
      ['white', 'win', 'Sicilian Defense Open'],
      ['black', 'loss', 'Sicilian Defense Open'],
      ['white', 'draw', null],
    ]);
    expect(games[0]!.game).toMatchObject({
      key: 'moijoueur|uuid-10001', id: 'chesscom:uuid-10001', eco: 'B20',
      endTime: 1_790_000_000_000, timeClass: 'blitz', black: { username: 'adversaire', rating: 1250 },
    });
  });
  it('nettoie le nom de l’ouverture', () => {
    expect(openingFromUrl('https://www.chess.com/openings/Pirc-Defense')).toBe('Pirc Defense');
    expect(openingFromUrl(undefined)).toBeNull();
  });
  it('reconnaît les liens de partie', () => {
    const ids = [
      'https://www.chess.com/game/live/105677420787',
      'https://www.chess.com/live/game/105677420787?username=x',
      'https://www.chess.com/analysis/game/live/105677420787/review',
      'chess.com/fr/game/daily/105677420787',
      'https://www.chess.com/game/105677420787#4',
    ].map(gameIdFromLink);
    expect(new Set(ids)).toEqual(new Set(['105677420787']));
    expect(gameIdFromLink('https://www.chess.com/member/erik')).toBeNull();
    expect(gameIdFromLink('https://lichess.org/abcdefgh')).toBeNull();
  });
  it('valide un pseudo et la fin d’un mois', () => {
    expect([isUsername('Moi_Joueur-1'), isUsername('a b'), isUsername('../x')]).toEqual([true, false, false]);
    expect(isMonthSettled('2026/09', Date.UTC(2026, 8, 30), DAY)).toBe(false);
    expect(isMonthSettled('2026/12', Date.UTC(2027, 0, 2), DAY)).toBe(true);
  });
});

describe('client de l’API', () => {
  const reply = (status: number, body: unknown = {}, headers = {}) =>
    new Response(JSON.stringify(body), { status, headers });

  it('réessaie après une limite de débit, en respectant le délai demandé', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(reply(429, {}, { 'Retry-After': '20' }))
      .mockRejectedValueOnce(new TypeError('réseau'))
      .mockResolvedValueOnce(reply(200, { ok: 1 }));
    const wait = vi.fn(async (_ms: number) => {});
    const api = createChesscomApi(fetchFn, wait);
    await expect(api.archives('Moi', signal())).resolves.toEqual({ ok: 1 });
    expect(wait.mock.calls.slice(0, 2).map(([ms]) => ms)).toEqual([20_000, CHESSCOM.retryMs[1]]);
    expect(fetchFn.mock.calls[0]![0]).toBe('https://api.chess.com/pub/player/moi/games/archives');
  });
  it('n’insiste pas si le joueur n’existe pas, et abandonne après les essais prévus', async () => {
    const missing = vi.fn(async () => reply(404));
    await expect(createChesscomApi(missing, async () => {}).archives('x', signal()))
      .rejects.toMatchObject({ problem: 'notFound' });
    expect(missing).toHaveBeenCalledTimes(1);
    const broken = vi.fn(async () => reply(500));
    await expect(createChesscomApi(broken, async () => {}).archives('x', signal()))
      .rejects.toMatchObject({ problem: 'server' });
    expect(broken).toHaveBeenCalledTimes(CHESSCOM.retryMs.length + 1);
  });
  it('n’envoie jamais deux requêtes à la fois et fait une pause entre elles', async () => {
    let active = 0;
    let peak = 0;
    const events: string[] = [];
    const fetchFn = vi.fn(async () => {
      peak = Math.max(peak, ++active);
      events.push('requête');
      await Promise.resolve();
      active--;
      return reply(200);
    });
    const api = createChesscomApi(fetchFn, async (ms) => void events.push(`pause ${ms}`));
    await Promise.all([api.month('a', '2026/01', signal()), api.month('a', '2026/02', signal())]);
    expect(peak).toBe(1);
    expect(events.slice(0, 3)).toEqual(['requête', `pause ${CHESSCOM.gapMs}`, 'requête']);
  });
});

describe('filtres', () => {
  const now = Date.UTC(2026, 8, 30);
  const games = parseMonth(
    {
      games: [
        rawGame({ id: 1, endTime: now / 1000 - 3600, timeClass: 'rapid' }),
        rawGame({ id: 2, endTime: now / 1000 - 40 * 24 * 3600, black: 'Éloïse' }),
        rawGame({ id: 3, endTime: now / 1000 - 7200, white: 'z', black: 'moijoueur', eco: null }),
      ],
    },
    'moijoueur', '2026/09',
  ).games.map(({ game }) => game);
  const ids = (patch: object, accuracy: (id: string) => number | null = () => null) =>
    filterGames(games, { ...NO_FILTERS, ...patch }, (g) => accuracy(g.id), now).map((g) => g.url.at(-1));

  it('combine les critères', () => {
    expect(ids({})).toEqual(['1', '3', '2']);
    expect(ids({ days: 7 })).toEqual(['1', '3']);
    expect(ids({ timeClass: 'blitz', color: 'white' })).toEqual(['2']);
    expect(ids({ outcome: 'loss' })).toEqual(['3']);
    expect(ids({ search: 'eloise' })).toEqual(['2']);
    expect(ids({ search: 'sicilian b20' })).toEqual(['1', '2']);
  });
  it('trie par précision, les parties non analysées à la fin', () => {
    expect(ids({ sort: 'accuracy' }, (id) => (id.endsWith('2') ? 60 : id.endsWith('3') ? 80 : null)))
      .toEqual(['2', '3', '1']);
  });
  it('choisit les dernières parties à analyser, quel que soit le tri', () => {
    const oldest = filterGames(games, { ...NO_FILTERS, sort: 'oldest' }, () => null, now);
    const next = (size: number, done: string[] = []) =>
      nextToAnalyze(oldest, size, (id) => done.some((end) => id.endsWith(end))).map((g) => g.url.at(-1));
    expect(next(2)).toEqual(['1', '3']);
    expect(next(2, ['1'])).toEqual(['3', '2']);
    expect(next(10, ['1', '2', '3'])).toEqual([]);
  });
});

describe('synchronisation', () => {
  let now = Date.UTC(2026, 8, 25);
  let calls: string[] = [];
  let months: Record<string, unknown[]> = {};
  const api: ChesscomApi = {
    archives: async () => {
      calls.push('archives');
      return archives(...Object.keys(months));
    },
    month: async (_user, month) => {
      calls.push(month);
      return { games: months[month] };
    },
  };
  const newStore = () => {
    const store = createChesscomStore(api, () => now);
    store.setState({ username: 'MoiJoueur' });
    return store;
  };
  const many = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => rawGame({ id: from + i }));

  beforeEach(async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
    await Promise.all(db.tables.map((table) => table.clear()));
    now = Date.UTC(2026, 8, 25);
    calls = [];
    months = { '2026/07': many(70000, 5), '2026/08': many(80000, 20), '2026/09': many(90000, 15) };
  });

  it('remonte les mois, puis ne télécharge que ce qui peut avoir changé', async () => {
    const store = newStore();
    await store.getState().sync();
    expect(calls).toEqual(['archives', '2026/09', '2026/08']);
    expect(await db.chesscomGames.count()).toBe(35);

    calls = [];
    now = Date.UTC(2026, 9, 3);
    months['2026/09']!.push(rawGame({ id: 95000 }));
    months['2026/10'] = many(96000, 1);
    await store.getState().sync();
    // Août était terminé au premier passage ; septembre, non.
    expect(calls).toEqual(['archives', '2026/10', '2026/09']);
    expect(await db.chesscomGames.count()).toBe(37);

    calls = [];
    await store.getState().loadOlder();
    expect(calls).toEqual(['2026/07']);
    await store.getState().loadOlder();
    expect(calls).toEqual(['2026/07']);
  });
  it('retrouve une partie par son lien, au besoin dans un mois non chargé', async () => {
    const store = newStore();
    await store.getState().sync();
    calls = [];
    const found = await store.getState().findLink('https://www.chess.com/game/live/70003');
    expect(found?.id).toBe('chesscom:uuid-70003');
    expect(calls).toContain('2026/07');
    expect(await store.getState().findLink('https://www.chess.com/game/live/12345')).toBeNull();
    expect(store.getState().problem).toBe('linkNotFound');
    await store.getState().findLink('bonjour');
    expect(store.getState().problem).toBe('link');
  });
  it('signale une erreur et redevient disponible', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    const store = createChesscomStore({ ...api, archives: async () => ({}) }, () => now);
    store.setState({ username: 'x1' });
    await store.getState().sync();
    expect(store.getState()).toMatchObject({ problem: 'storage', busy: false });
  });
  it('ouvre la partie du côté du joueur, avec ses horloges', async () => {
    months = { '2026/09': [rawGame({ id: 90001, white: 'z', black: 'MoiJoueur' })] };
    await newStore().getState().sync();
    const [game] = await db.chesscomGames.toArray();
    await openChesscomGame(game!);
    const { orientation, session, kind, tree } = useBoardStore.getState();
    expect([orientation, session.id, kind]).toEqual(['black', 'chesscom:uuid-90001', 'import']);
    expect(gameLine(tree).map((n) => n.clockMs)).toEqual([undefined, 178_500, 179_000]);
    await expect(chesscomTree('chesscom:inconnue')).rejects.toThrow();
  });
});

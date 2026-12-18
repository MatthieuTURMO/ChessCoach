import { create } from 'zustand';
import { ChesscomError, createChesscomApi } from '../chesscom/api';
import type { ChesscomApi, ChesscomProblem } from '../chesscom/api';
import { gameIdFromLink, isMonthSettled, isUsername, parseArchives, parseMonth } from '../chesscom/parse';
import type { ChesscomGame } from '../chesscom/types';
import { CHESSCOM } from '../config/chesscom';
import { db } from '../db/database';
import { importPgn } from '../domain/pgn/importPgn';
import type { GameTree } from '../domain/tree/types';
import { useGameStore } from './gameStore';
import { openSavedGame } from './library';

const USERNAME_KEY = 'chesscoach.chesscom';

type Problem = ChesscomProblem | 'username' | 'link' | 'linkNotFound' | 'noGames' | 'storage';

interface ChesscomState {
  username: string | null;
  busy: boolean;
  /** Mois en cours de téléchargement. */
  month: string | null;
  problem: Problem | null;
  setUsername(name: string): void;
  forgetUsername(): void;
  /** Récupère les nouvelles parties. */
  sync(): Promise<void>;
  /** Télécharge le mois suivant, en remontant le temps. */
  loadOlder(): Promise<void>;
  /** Cherche la partie d'un lien, en remontant les archives si besoin. */
  findLink(link: string): Promise<ChesscomGame | null>;
  cancel(): void;
}

function storedUsername(): string | null {
  try {
    return localStorage.getItem(USERNAME_KEY);
  } catch {
    return null;
  }
}

/** Mois connus de `player`, du plus récent au plus ancien, et ceux déjà téléchargés. */
async function monthsOf(player: string) {
  const [archive, loaded] = await Promise.all([
    db.chesscomPlayers.get(player),
    db.chesscomMonths.where('player').equals(player).toArray(),
  ]);
  return { months: archive?.months ?? [], loaded: new Map(loaded.map((m) => [m.month, m])) };
}

export function createChesscomStore(api: ChesscomApi, now: () => number = Date.now) {
  let controller = new AbortController();

  return create<ChesscomState>()((set, get) => {
    /** Une seule opération à la fois ; les erreurs deviennent un message. */
    async function run<T>(task: (player: string, signal: AbortSignal) => Promise<T>): Promise<T | null> {
      const player = get().username?.toLowerCase();
      if (!player || get().busy) return null;
      controller = new AbortController();
      const { signal } = controller;
      set({ busy: true, problem: null });
      try {
        return await task(player, signal);
      } catch (error) {
        if (signal.aborted) return null;
        console.error('Chess.com', error);
        set({ problem: error instanceof ChesscomError ? error.problem : 'storage' });
        return null;
      } finally {
        if (controller.signal === signal) set({ busy: false, month: null });
      }
    }

    async function refreshArchives(player: string, signal: AbortSignal) {
      const months = parseArchives(await api.archives(player, signal));
      await db.chesscomPlayers.put({ player, months, syncedAt: now() });
    }

    async function download(player: string, month: string, signal: AbortSignal): Promise<number> {
      set({ month });
      const fetchedAt = now();
      const { games, ignored } = parseMonth(await api.month(player, month, signal), player, month);
      signal.throwIfAborted();
      await db.transaction('rw', db.chesscomGames, db.chesscomPgns, db.chesscomMonths, async () => {
        await db.chesscomGames.bulkPut(games.map(({ game }) => game));
        await db.chesscomPgns.bulkPut(games.map(({ game, pgn }) => ({ id: game.id, pgn })));
        await db.chesscomMonths.put({ player, month, fetchedAt, count: games.length, ignored });
      });
      return games.length;
    }

    async function downloadOlder(player: string, signal: AbortSignal): Promise<boolean> {
      const { months, loaded } = await monthsOf(player);
      const next = months.find((month) => !loaded.has(month));
      if (next === undefined) return false;
      await download(player, next, signal);
      return true;
    }

    return {
      username: storedUsername(),
      busy: false,
      month: null,
      problem: null,

      setUsername(name) {
        const username = name.trim();
        if (!isUsername(username)) {
          set({ problem: 'username' });
          return;
        }
        get().cancel();
        localStorage.setItem(USERNAME_KEY, username);
        set({ username, problem: null });
        void get().sync();
      },
      forgetUsername() {
        get().cancel();
        localStorage.removeItem(USERNAME_KEY);
        set({ username: null, problem: null });
      },

      async sync() {
        await run(async (player, signal) => {
          await refreshArchives(player, signal);
          const { months, loaded } = await monthsOf(player);
          if (months.length === 0) set({ problem: 'noGames' });
          if (loaded.size === 0) {
            let count = 0;
            for (const month of months.slice(0, CHESSCOM.firstLoadMonths)) {
              count += await download(player, month, signal);
              if (count >= CHESSCOM.firstLoadGames) break;
            }
            return;
          }
          const oldest = [...loaded.keys()].sort()[0]!;
          for (const month of months.filter((m) => m >= oldest)) {
            const known = loaded.get(month);
            if (known && isMonthSettled(month, known.fetchedAt, CHESSCOM.settledMs)) continue;
            await download(player, month, signal);
          }
        });
      },

      async loadOlder() {
        await run(downloadOlder);
      },

      async findLink(link) {
        const id = gameIdFromLink(link);
        if (id === null) {
          set({ problem: 'link' });
          return null;
        }
        return run(async (player, signal) => {
          const find = () =>
            db.chesscomGames
              .where('player').equals(player)
              .filter((game) => game.url.endsWith(`/${id}`))
              .first();
          let found = await find();
          if (!found) {
            await refreshArchives(player, signal);
            const { months, loaded } = await monthsOf(player);
            for (const month of months) {
              const known = loaded.get(month);
              if (known && isMonthSettled(month, known.fetchedAt, CHESSCOM.settledMs)) continue;
              await download(player, month, signal);
              found = await find();
              if (found) break;
            }
          }
          if (!found) set({ problem: 'linkNotFound' });
          return found ?? null;
        });
      },

      cancel() {
        controller.abort();
        set({ busy: false, month: null });
      },
    };
  });
}

export const useChesscomStore = createChesscomStore(createChesscomApi());

/** Arbre de la partie : celui déjà annoté s'il existe, sinon le PGN d'origine. */
export async function chesscomTree(id: string): Promise<GameTree> {
  const saved = await db.games.get(id);
  if (saved) return saved.tree;
  const record = await db.chesscomPgns.get(id);
  const tree = record && importPgn(record.pgn).games[0];
  if (!tree) throw new Error(`Partie illisible : ${id}`);
  return tree;
}

export async function openChesscomGame({ id, color, endTime }: ChesscomGame): Promise<void> {
  if (await openSavedGame(id)) return;
  useGameStore
    .getState()
    .openBoard('import', await chesscomTree(id), color, { id, createdAt: endTime });
}

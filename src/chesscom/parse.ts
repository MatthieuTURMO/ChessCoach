import type { ChesscomGame, ChesscomPlayer, Outcome, ParsedMonth, TimeClass } from './types';

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

const DRAWS = new Set([
  'agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient',
]);
const TIME_CLASSES: readonly string[] = ['bullet', 'blitz', 'rapid', 'daily'];

/** Mois disponibles (AAAA/MM), du plus récent au plus ancien. */
export function parseArchives(body: unknown): string[] {
  const archives = isObject(body) ? body['archives'] : null;
  if (!Array.isArray(archives)) throw new Error('Liste de mois illisible');
  return archives
    .flatMap((url) => /(\d{4}\/\d{2})$/.exec(String(url))?.[1] ?? [])
    .sort()
    .reverse();
}

export function parseMonth(body: unknown, username: string, month: string): ParsedMonth {
  const list = isObject(body) ? body['games'] : null;
  if (!Array.isArray(list)) throw new Error('Mois illisible');
  const games = list.flatMap((raw) => parseGame(raw, username.toLowerCase(), month) ?? []);
  return { games, ignored: list.length - games.length };
}

function parseGame(raw: unknown, player: string, month: string) {
  if (!isObject(raw) || raw['rules'] !== 'chess') return null;
  const { pgn, url, uuid, end_time: endTime, time_class: timeClass } = raw;
  const white = parsePlayer(raw['white']);
  const black = parsePlayer(raw['black']);
  if (
    typeof pgn !== 'string' || typeof url !== 'string' || typeof endTime !== 'number' ||
    !TIME_CLASSES.includes(String(timeClass)) || !white || !black
  ) {
    return null;
  }
  const color = white.username.toLowerCase() === player ? 'white' : 'black';
  const me = color === 'white' ? white : black;
  if (me.username.toLowerCase() !== player) return null;
  const id = typeof uuid === 'string' ? uuid : url;
  const game: ChesscomGame = {
    key: `${player}|${id}`,
    id: `chesscom:${id}`,
    player,
    month,
    url,
    endTime: endTime * 1000,
    timeClass: timeClass as TimeClass,
    timeControl: String(raw['time_control'] ?? ''),
    rated: raw['rated'] === true,
    white: { username: white.username, rating: white.rating },
    black: { username: black.username, rating: black.rating },
    color,
    outcome: outcomeOf(me.result),
    eco: /\[ECO "([A-E]\d\d)"\]/.exec(pgn)?.[1] ?? null,
    opening: openingFromUrl(raw['eco'] ?? /\[ECOUrl "([^"]+)"\]/.exec(pgn)?.[1]),
  };
  return { game, pgn };
}

function parsePlayer(raw: unknown): (ChesscomPlayer & { result: string }) | null {
  if (!isObject(raw) || typeof raw['username'] !== 'string') return null;
  const rating = raw['rating'];
  return {
    username: raw['username'],
    rating: typeof rating === 'number' ? rating : null,
    result: String(raw['result'] ?? ''),
  };
}

const outcomeOf = (result: string): Outcome =>
  result === 'win' ? 'win' : DRAWS.has(result) ? 'draw' : 'loss';

/** « …/openings/Sicilian-Defense-Open-2...Nc6-3.d4 » devient « Sicilian Defense Open ». */
export function openingFromUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const slug = url.split('/').at(-1) ?? '';
  const name = slug.replace(/-\d+\..*$/, '').replaceAll('-', ' ').trim();
  return name && name !== 'Undefined' ? name : null;
}

/** Numéro de partie d'un lien Chess.com, sous ses différentes formes ; null sinon. */
export function gameIdFromLink(link: string): string | null {
  const match = /chess\.com\/(?:[a-z-]+\/)*(\d{5,})(?:[/?#]|$)/i.exec(link.trim());
  return match?.[1] ?? null;
}

export const isUsername = (name: string) => /^[A-Za-z0-9_-]{2,30}$/.test(name);

/** Un mois est définitif une fois terminé (heure UTC), avec une marge. */
export function isMonthSettled(month: string, fetchedAt: number, marginMs: number): boolean {
  const [year, number] = month.split('/').map(Number) as [number, number];
  return fetchedAt >= Date.UTC(year, number, 1) + marginMs;
}


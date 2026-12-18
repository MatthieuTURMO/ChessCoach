import { OPENINGS } from '../config/openings';

export interface MastersMove {
  san: string;
  games: number;
  /** Pourcentages de victoires blanches, de nulles et de victoires noires. */
  white: number;
  draws: number;
  black: number;
}

export interface MastersStats {
  games: number;
  moves: MastersMove[];
}

const count = (value: unknown) => (typeof value === 'number' && value >= 0 ? value : 0);

export function parseMasters(body: unknown): MastersStats {
  const raw = body as { white?: unknown; draws?: unknown; black?: unknown; moves?: unknown } | null;
  if (!raw || !Array.isArray(raw.moves)) throw new Error('Statistiques illisibles');
  const moves = raw.moves.flatMap((move: Record<string, unknown>) => {
    const [white, draws, black] = [count(move['white']), count(move['draws']), count(move['black'])];
    const games = white + draws + black;
    if (typeof move['san'] !== 'string' || games === 0) return [];
    const percent = (part: number) => (100 * part) / games;
    return [{ san: move['san'], games, white: percent(white), draws: percent(draws), black: percent(black) }];
  });
  return { games: count(raw.white) + count(raw.draws) + count(raw.black), moves };
}

const cache = new Map<string, MastersStats>();

/** Seule la position est envoyée. */
export async function fetchMasters(fen: string, signal: AbortSignal): Promise<MastersStats> {
  const known = cache.get(fen);
  if (known) return known;
  const { url, moves } = OPENINGS.masters;
  const query = new URLSearchParams({ fen, moves: String(moves), topGames: '0' });
  const response = await fetch(`${url}?${query}`, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error(`Lichess : ${response.status}`);
  const stats = parseMasters(await response.json());
  cache.set(fen, stats);
  return stats;
}

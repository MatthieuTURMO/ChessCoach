import { canWinByMating } from '../chess/position';
import type { Color, GameStatus } from '../chess/position';

export type GameResult =
  | { winner: Color; reason: 'checkmate' | 'resign' | 'timeout' }
  | {
      winner: null;
      reason: 'stalemate' | 'insufficient' | 'threefold' | 'fifty' | 'agreement' | 'timeoutDraw';
    };

export function resultFromStatus(status: GameStatus): GameResult | null {
  switch (status.kind) {
    case 'playing':
      return null;
    case 'checkmate':
      return { winner: status.winner, reason: 'checkmate' };
    case 'draw':
      return { winner: null, reason: status.reason };
  }
}

/** Au temps, la partie est nulle si l'adversaire n'a pas de quoi mater. */
export function timeoutResult(fen: string, flagged: Color): GameResult {
  const winner: Color = flagged === 'white' ? 'black' : 'white';
  return canWinByMating(fen, winner)
    ? { winner, reason: 'timeout' }
    : { winner: null, reason: 'timeoutDraw' };
}

const DRAW_MIN_PLY = 30;
const DRAW_MAX_BOT_CP = 20;

/** Le robot accepte la nulle passé l'ouverture, s'il n'est pas mieux. */
export function botAcceptsDraw(botCp: number, ply: number): boolean {
  return ply >= DRAW_MIN_PLY && botCp <= DRAW_MAX_BOT_CP;
}

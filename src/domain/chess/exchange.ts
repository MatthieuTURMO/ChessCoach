import type { Chess } from 'chessops/chess';
import { ROLES } from 'chessops/types';
import type { Color, Role, Square } from 'chessops/types';
import { positionFromFen } from './position';

export const PIECE_VALUE: Record<Role, number> = {
  pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0,
};

/** Le roi ne reprend qu'en dernier. */
const attackerCost = (role: Role) => (role === 'king' ? 100 : PIECE_VALUE[role]);

/**
 * Gain matériel du camp au trait s'il engage les échanges sur `target`, chacun
 * capturant avec sa pièce la moins chère et pouvant s'arrêter. Seuls les coups
 * légaux comptent : une pièce clouée ne défend pas.
 */
export function exchangeGain(pos: Chess, target: Square): number {
  const victim = pos.board.get(target);
  if (!victim || victim.color === pos.turn) return 0;
  let attacker: { from: Square; role: Role } | null = null;
  for (const [from, dests] of pos.allDests()) {
    if (!dests.has(target)) continue;
    const role = pos.board.getRole(from)!;
    if (!attacker || attackerCost(role) < attackerCost(attacker.role)) attacker = { from, role };
  }
  if (!attacker) return 0;
  const next = pos.clone();
  const promotes = attacker.role === 'pawn' && (target < 8 || target >= 56);
  next.play({ from: attacker.from, to: target, promotion: promotes ? 'queen' : undefined });
  return Math.max(0, PIECE_VALUE[victim.role] - exchangeGain(next, target));
}

/** Meilleur gain par échange pour le camp au trait, sur toutes les cases. */
export function bestExchangeGain(fen: string): number {
  const pos = positionFromFen(fen);
  let best = 0;
  for (const target of pos.board[pos.turn === 'white' ? 'black' : 'white']) {
    best = Math.max(best, exchangeGain(pos, target));
  }
  return best;
}

/** Matériel des Blancs moins celui des Noirs. */
export function materialBalance(fen: string): number {
  const { board } = positionFromFen(fen);
  let balance = 0;
  for (const [, piece] of board) {
    balance += piece.color === 'white' ? PIECE_VALUE[piece.role] : -PIECE_VALUE[piece.role];
  }
  return balance;
}

/**
 * Pièces prises par chaque camp, de la moins chère à la plus chère. `fens` : positions
 * successives. On compare coup par coup : un pion promu n'est pas une pièce prise.
 */
export function capturedPieces(fens: readonly string[]): Record<Color, Role[]> {
  const taken: Record<Color, Role[]> = { white: [], black: [] };
  const positions = fens.map(positionFromFen);
  positions.slice(1).forEach((after, i) => {
    const before = positions[i]!;
    const victim = before.turn === 'white' ? 'black' : 'white';
    const role = ROLES.find(
      (r) => after.board.pieces(victim, r).size() < before.board.pieces(victim, r).size(),
    );
    if (role) taken[before.turn].push(role);
  });
  const byRole = (a: Role, b: Role) => ROLES.indexOf(a) - ROLES.indexOf(b);
  return { white: taken.white.sort(byRole), black: taken.black.sort(byRole) };
}

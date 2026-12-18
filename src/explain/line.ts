import { between, attacks } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import type { Color, Role, Square } from 'chessops/types';
import { makeSquare, parseSquare } from 'chessops/util';
import { EXPLANATION } from '../config/explanation';
import { PIECE_VALUE, exchangeGain } from '../domain/chess/exchange';
import { playUci, positionFromFen } from '../domain/chess/position';
import type { Balance, Piece } from './types';

/** Un coup d'une ligne du moteur, avec les positions avant et après. */
export interface Step {
  uci: string;
  san: string;
  color: Color;
  from: Square;
  to: Square;
  /** Rôle avant une éventuelle promotion. */
  role: Role;
  captured: Role | null;
  promotion: Role | null;
  before: Chess;
  after: Chess;
}

export const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

export function walkLine(fen: string, ucis: readonly string[], max: number): Step[] {
  const steps: Step[] = [];
  let current = fen;
  let before = positionFromFen(fen);
  for (const uci of ucis.slice(0, max)) {
    const played = playUci(current, uci);
    if (!played) break;
    const from = parseSquare(played.uci.slice(0, 2))!;
    const to = parseSquare(played.uci.slice(2, 4))!;
    const role = before.board.getRole(from)!;
    const after = positionFromFen(played.fen);
    const enPassant = role === 'pawn' && from % 8 !== to % 8 && !before.board.occupied.has(to);
    steps.push({
      uci: played.uci,
      san: played.san,
      color: before.turn,
      from,
      to,
      role,
      captured: enPassant ? 'pawn' : (before.board.getRole(to) ?? null),
      promotion: played.uci.length > 4 ? after.board.getRole(to)! : null,
      before,
      after,
    });
    current = played.fen;
    before = after;
  }
  return steps;
}

export function pieceAt(pos: Chess, square: Square): Piece {
  return { role: pos.board.getRole(square)!, square: makeSquare(square) };
}

/** Cases attaquées par la pièce, sans tenir compte des clouages. */
export function attacksFrom(pos: Chess, square: Square, occupied = pos.board.occupied) {
  return attacks(pos.board.get(square)!, square, occupied);
}

/** Même position, trait à `color` ; null si cela laisserait un roi en prise. */
export function withTurn(pos: Chess, color: Color): Chess | null {
  if (pos.turn === color) return pos;
  if (pos.isCheck()) return null;
  const next = pos.clone();
  next.turn = color;
  next.epSquare = undefined;
  return next;
}

/** Ce que `by` gagnerait en prenant sur `square` si c'était à lui de jouer. */
export function threatOn(pos: Chess, square: Square, by: Color): number {
  const turned = withTurn(pos, by);
  return turned ? exchangeGain(turned, square) : 0;
}

/** Première pièce et pièce cachée derrière elle, sur chaque rayon partant de `from`. */
export function xrays(pos: Chess, from: Square): { front: Square; behind: Square }[] {
  const piece = pos.board.get(from);
  if (!piece || !['bishop', 'rook', 'queen'].includes(piece.role)) return [];
  const { occupied } = pos.board;
  const direct = attacksFrom(pos, from);
  return [...direct.intersect(occupied)].flatMap((front) =>
    [...attacksFrom(pos, from, occupied.without(front)).diff(direct).intersect(occupied)]
      .filter((behind) => between(from, behind).has(front))
      .map((behind) => ({ front, behind })),
  );
}

export function materialFor(pos: Chess, color: Color): number {
  let total = 0;
  for (const [, piece] of pos.board) {
    total += PIECE_VALUE[piece.role] * (piece.color === color ? 1 : -1);
  }
  return total;
}

export interface Outcome {
  /** Variation du matériel de `color`, une fois les échanges terminés. */
  gain: number;
  /** Nombre de coups de la ligne nécessaires pour l'obtenir. */
  length: number;
}

/**
 * Bilan matériel d'une ligne. Seules comptent les positions calmes : en plein
 * échange, le décompte serait faux. Un écart d'un seul pion en bout de ligne est
 * ignoré : il est souvent repris juste après.
 */
export function outcome(steps: readonly Step[], color: Color): Outcome {
  if (!steps[0]) return { gain: 0, length: 0 };
  const base = materialFor(steps[0].before, color);
  const settled = steps.flatMap((step, i) => {
    const next = steps[i + 1];
    const calm = next
      ? !next.captured && !next.promotion && !step.after.isCheck()
      : step.after.isEnd() || (!step.after.isCheck() && exchangeGain(step.after, step.to) === 0);
    return calm ? [{ gain: materialFor(step.after, color) - base, length: i + 1 }] : [];
  });
  for (;;) {
    const last = settled.at(-1);
    if (!last) return { gain: 0, length: 0 };
    const change = settled.findLastIndex((point) => point.gain !== last.gain);
    const reached = settled[change + 1]!;
    const isPawn = Math.abs(last.gain - (settled[change]?.gain ?? 0)) === 1;
    if (!isPawn || steps.length - reached.length >= EXPLANATION.pawnHoldPlies) return reached;
    settled.length = change + 1;
  }
}

/** Même genre de pièce pour un échange : cavalier contre fou est équilibré. */
const tradeable = (a: Role, b: Role) => PIECE_VALUE[a] === PIECE_VALUE[b];

/** Pièces perdues et gagnées par `color` pendant la ligne. */
export function balanceOf(steps: readonly Step[], color: Color): Balance {
  const lost: Role[] = [];
  const won: Role[] = [];
  for (const step of steps) {
    if (step.captured) (step.color === color ? won : lost).push(step.captured);
  }
  for (const role of [...lost]) {
    const match = won.findIndex((w) => tradeable(w, role));
    if (match < 0) continue;
    won.splice(match, 1);
    lost.splice(lost.indexOf(role), 1);
  }
  const byValue = (a: Role, b: Role) => PIECE_VALUE[b] - PIECE_VALUE[a];
  return { lost: lost.sort(byValue), won: won.sort(byValue) };
}

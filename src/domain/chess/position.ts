import { Chess, normalizeMove } from 'chessops/chess';
import { chessgroundDests } from 'chessops/compat';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import type { Color, NormalMove, Role, SquareName } from 'chessops/types';
import { isNormal } from 'chessops/types';
import { makeSquare, makeUci, parseSquare, parseUci } from 'chessops/util';

export { INITIAL_FEN };
export type { Color, Role, SquareName };
export type PromotionRole = Extract<Role, 'queen' | 'rook' | 'bishop' | 'knight'>;

export interface PlayedMove {
  /** UCI standard : le roque est noté e1g1, jamais e1h1. */
  uci: string;
  san: string;
  fen: string;
}

/** Lève une erreur si la FEN est syntaxiquement invalide ou la position illégale. */
export function positionFromFen(fen: string): Chess {
  const setup = parseFen(fen).unwrap();
  return Chess.fromSetup(setup).unwrap();
}

export function normalizeFen(fen: string): string {
  return makeFen(positionFromFen(fen).toSetup());
}

/** Identité d'une position pour les répétitions et transpositions (sans compteurs). */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function turnOf(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'black' : 'white';
}

/** Nombre de demi-coups joués depuis le début de la partie, d'après la FEN. */
export function plyOf(fen: string): number {
  const fullmoves = Number(fen.split(' ')[5] ?? '1');
  return (fullmoves - 1) * 2 + (turnOf(fen) === 'black' ? 1 : 0);
}

function standardUci(pos: Chess, move: NormalMove): string {
  const isCastling =
    pos.board.king.has(move.from) && pos.board[pos.turn].has(move.to);
  if (!isCastling) return makeUci(move);
  const rank = move.from - (move.from % 8);
  const to = rank + (move.to > move.from ? 6 : 2);
  return makeUci({ from: move.from, to });
}

/** Joue un coup UCI. Renvoie null s'il est illégal (y compris promotion non précisée). */
export function playUci(fen: string, uci: string): PlayedMove | null {
  const parsed = parseUci(uci);
  if (!parsed || !isNormal(parsed)) return null;
  const pos = positionFromFen(fen);
  const move = normalizeMove(pos, parsed);
  if (!isNormal(move) || !pos.isLegal(move)) return null;
  const normalizedUci = standardUci(pos, move);
  const san = makeSanAndPlay(pos, move);
  return { uci: normalizedUci, san, fen: makeFen(pos.toSetup()) };
}

/** Joue un coup SAN en modifiant `pos` : évite de relire une FEN à chaque coup importé. */
export function playSanOn(pos: Chess, san: string): PlayedMove | null {
  const move = parseSan(pos, san);
  if (!move || !isNormal(move)) return null;
  const uci = standardUci(pos, move);
  const normalizedSan = makeSanAndPlay(pos, move);
  return { uci, san: normalizedSan, fen: makeFen(pos.toSetup()) };
}

export function legalDests(fen: string): Map<SquareName, SquareName[]> {
  return chessgroundDests(positionFromFen(fen));
}

export function needsPromotion(fen: string, from: SquareName, to: SquareName): boolean {
  const pos = positionFromFen(fen);
  return (
    pos.board.pawn.has(parseSquare(from)) && (to.endsWith('8') || to.endsWith('1'))
  );
}

export function checkedKingSquare(fen: string): SquareName | null {
  const pos = positionFromFen(fen);
  const king = pos.board.kingOf(pos.turn);
  return pos.isCheck() && king !== undefined ? makeSquare(king) : null;
}

export type GameStatus =
  | { kind: 'playing'; turn: Color; check: boolean }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'draw'; reason: 'stalemate' | 'insufficient' | 'threefold' | 'fifty' };

/** `fens` : toutes les positions de la racine à la position courante, incluse. */
export function gameStatus(fens: readonly string[]): GameStatus {
  const fen = fens.at(-1);
  if (fen === undefined) throw new Error('gameStatus : aucune position');
  const pos = positionFromFen(fen);
  if (pos.isCheckmate()) {
    return { kind: 'checkmate', winner: pos.turn === 'white' ? 'black' : 'white' };
  }
  if (pos.isStalemate()) return { kind: 'draw', reason: 'stalemate' };
  if (pos.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient' };
  const key = positionKey(fen);
  if (fens.filter((f) => positionKey(f) === key).length >= 3) {
    return { kind: 'draw', reason: 'threefold' };
  }
  if (pos.halfmoves >= 100) return { kind: 'draw', reason: 'fifty' };
  return { kind: 'playing', turn: pos.turn, check: pos.isCheck() };
}

export function canWinByMating(fen: string, color: Color): boolean {
  return !positionFromFen(fen).hasInsufficientMaterial(color);
}

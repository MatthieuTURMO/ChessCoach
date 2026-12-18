import { IllegalSetup } from 'chessops/chess';
import { parseBoardFen, parseFen } from 'chessops/fen';
import { parseSquare } from 'chessops/util';
import { normalizeFen } from './position';
import type { Color, Role } from './position';

export type FenProblem = 'syntax' | 'kings' | 'oppositeCheck' | 'pawns';

export type FenCheck = { ok: true; fen: string } | { ok: false; problem: FenProblem };

/** Vérifie une FEN saisie et la normalise. Les champs finaux peuvent manquer. */
export function checkFen(text: string): FenCheck {
  const fen = text.trim().replace(/\s+/g, ' ');
  if (!fen || parseFen(fen).isErr) return { ok: false, problem: 'syntax' };
  try {
    return { ok: true, fen: normalizeFen(fen) };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === IllegalSetup.OppositeCheck) return { ok: false, problem: 'oppositeCheck' };
    if (message === IllegalSetup.PawnsOnBackrank) return { ok: false, problem: 'pawns' };
    return { ok: false, problem: 'kings' };
  }
}

export interface PositionSetup {
  /** Premier champ d'une FEN : le placement des pièces. */
  board: string;
  turn: Color;
  /** Sous-ensemble de « KQkq ». */
  castling: string;
}

/** Roques encore possibles d'après la place des rois et des tours. */
export function possibleCastling(board: string): string {
  const pieces = parseBoardFen(board).unwrap(
    (value) => value,
    () => null,
  );
  if (!pieces) return '';
  const has = (square: 'e1' | 'h1' | 'a1' | 'e8' | 'h8' | 'a8', color: Color, role: Role) => {
    const piece = pieces.get(parseSquare(square));
    return piece?.color === color && piece.role === role;
  };
  const white = has('e1', 'white', 'king');
  const black = has('e8', 'black', 'king');
  return [
    white && has('h1', 'white', 'rook') && 'K',
    white && has('a1', 'white', 'rook') && 'Q',
    black && has('h8', 'black', 'rook') && 'k',
    black && has('a8', 'black', 'rook') && 'q',
  ]
    .filter(Boolean)
    .join('');
}

export function buildFen({ board, turn, castling }: PositionSetup): string {
  const possible = possibleCastling(board);
  const rights = [...castling].filter((right) => possible.includes(right)).join('');
  return `${board} ${turn === 'white' ? 'w' : 'b'} ${rights || '-'} - 0 1`;
}

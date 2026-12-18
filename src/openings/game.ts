import { parsePgn } from 'chessops/pgn';
import { INITIAL_FEN, playSanOn, positionFromFen } from '../domain/chess/position';
import type { GameTree, MoveNode } from '../domain/tree/types';
import { recognize, sansOf } from './book';
import type { Opening, OpeningBook } from './book';

export interface LineOpening {
  opening: Opening | null;
  /** Dernière position connue de la base ; null si aucune ne l'est. */
  known: MoveNode | null;
  /** Premier coup hors de la base, s'il y en a un. */
  left: MoveNode | null;
}

/** Ouverture d'une suite de nœuds partant de la racine. */
export function openingOfLine(book: OpeningBook, line: readonly MoveNode[]): LineOpening {
  const { opening, lastKnown } = recognize(book, line.map((node) => node.fen));
  return {
    opening,
    known: line[lastKnown] ?? null,
    left: lastKnown < 0 ? null : (line[lastKnown + 1] ?? null),
  };
}

/** Ouverture d'une partie importée, d'après ses premiers coups. */
export function openingOfPgn(book: OpeningBook, pgn: string, maxPlies: number): Opening | null {
  const game = parsePgn(pgn)[0];
  if (!game || game.headers.has('FEN')) return null;
  const pos = positionFromFen(INITIAL_FEN);
  const fens: string[] = [];
  for (const { san } of game.moves.mainline()) {
    const played = fens.length < maxPlies ? playSanOn(pos, san) : null;
    if (!played) break;
    fens.push(played.fen);
  }
  return recognize(book, fens).opening;
}

/** Coups UCI d'une ligne « 1. e4 e5 » depuis la position de départ, jusqu'au premier illégal. */
export function ucisOf(line: string): string[] {
  const pos = positionFromFen(INITIAL_FEN);
  const ucis: string[] = [];
  for (const san of sansOf(line)) {
    const played = playSanOn(pos, san);
    if (!played) break;
    ucis.push(played.uci);
  }
  return ucis;
}

export const startsNormally = (tree: GameTree) => tree.initialFen === INITIAL_FEN;

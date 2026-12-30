import { describe, expect, it } from 'vitest';
import { capturedPieces, materialBalance } from '../src/domain/chess/exchange';
import { INITIAL_FEN, playUci } from '../src/domain/chess/position';

const playAll = (ucis: string[], start = INITIAL_FEN) =>
  ucis.reduce((fens, uci) => [...fens, playUci(fens.at(-1)!, uci)!.fen], [start]);

describe('capturedPieces', () => {
  it('attribue chaque prise au camp qui l’a faite', () => {
    const fens = playAll(['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5g2', 'f1g2']);
    expect(capturedPieces(fens)).toEqual({ white: ['pawn', 'queen'], black: ['pawn', 'pawn'] });
    expect(materialBalance(fens.at(-1)!)).toBe(8);
  });
  it('compte une prise en passant', () => {
    const fens = playAll(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']);
    expect(capturedPieces(fens)).toEqual({ white: ['pawn'], black: [] });
    expect(materialBalance(fens.at(-1)!)).toBe(1);
  });
  it('ne prend pas une promotion ou un roque pour une prise', () => {
    const promotion = playAll(['a7a8q'], '8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(capturedPieces(promotion)).toEqual({ white: [], black: [] });
    expect(materialBalance(promotion.at(-1)!)).toBe(9);
    const castling = playAll(['e1g1'], 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(capturedPieces(castling)).toEqual({ white: [], black: [] });
  });
  it('compte la pièce prise lors d’une promotion', () => {
    const fens = playAll(['a7b8q'], '1n6/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(capturedPieces(fens)).toEqual({ white: ['knight'], black: [] });
  });
  it('ignore le matériel absent d’une position de départ construite', () => {
    expect(capturedPieces(['4k3/8/8/8/8/8/8/R3K3 w - - 0 1'])).toEqual({ white: [], black: [] });
  });
});

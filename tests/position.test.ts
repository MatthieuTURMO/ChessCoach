import { describe, expect, it } from 'vitest';
import {
  INITIAL_FEN, checkedKingSquare, gameStatus, legalDests, needsPromotion, playUci, plyOf,
} from '../src/domain/chess/position';
import { localizeSan } from '../src/domain/chess/san';

const playAll = (ucis: string[], start = INITIAL_FEN) =>
  ucis.reduce((fens, uci) => [...fens, playUci(fens.at(-1)!, uci)!.fen], [start]);

describe('playUci', () => {
  it('refuse un coup illégal ou mal formé', () => {
    expect(playUci(INITIAL_FEN, 'e2e5')).toBeNull();
    expect(playUci(INITIAL_FEN, 'zz')).toBeNull();
  });
  it('note les roques en UCI standard, quelle que soit la forme reçue', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    for (const uci of ['e1g1', 'e1h1']) {
      expect(playUci(fen, uci)).toMatchObject({ uci: 'e1g1', san: 'O-O' });
    }
    expect(playUci(fen, 'e1a1')).toMatchObject({ uci: 'e1c1', san: 'O-O-O' });
  });
  it('gère la prise en passant', () => {
    const fen = playAll(['e2e4', 'a7a6', 'e4e5', 'd7d5']).at(-1)!;
    const move = playUci(fen, 'e5d6')!;
    expect(move.san).toBe('exd6');
    expect(move.fen).toContain('rnbqkbnr/1pp1pppp/p2P4/8/');
  });
  it('exige la pièce de promotion', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
    expect(needsPromotion(fen, 'a7', 'a8')).toBe(true);
    expect(playUci(fen, 'a7a8')).toBeNull();
    expect(playUci(fen, 'a7a8n')!.san).toBe('a8=N');
  });
});

describe('gameStatus', () => {
  it('détecte le mat', () => {
    expect(gameStatus(playAll(['f2f3', 'e7e5', 'g2g4', 'd8h4']))).toEqual({
      kind: 'checkmate', winner: 'black',
    });
  });
  it.each([
    ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'stalemate'],
    ['7k/8/6K1/8/8/8/8/5B2 w - - 0 1', 'insufficient'],
    ['7k/8/6K1/8/8/8/8/R7 w - - 100 90', 'fifty'],
  ])('détecte la nulle %s', (fen, reason) => {
    expect(gameStatus([fen])).toEqual({ kind: 'draw', reason });
  });
  it('détecte la triple répétition, pas la double', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(gameStatus(playAll(shuffle)).kind).toBe('playing');
    expect(gameStatus(playAll([...shuffle, ...shuffle]))).toEqual({
      kind: 'draw', reason: 'threefold',
    });
  });
});

it('calcule ply, échec et destinations', () => {
  expect(plyOf(INITIAL_FEN)).toBe(0);
  expect(plyOf('7k/8/6K1/8/8/8/8/R7 b - - 0 12')).toBe(23);
  expect(checkedKingSquare('R6k/8/6K1/8/8/8/8/8 b - - 0 1')).toBe('h8');
  expect(legalDests(INITIAL_FEN).get('e2')?.toSorted()).toEqual(['e3', 'e4']);
});

it('traduit la notation en français', () => {
  expect(localizeSan('Nbxd7+', 'fr')).toBe('Cbxd7+');
  expect(localizeSan('a8=Q#', 'fr')).toBe('a8=D#');
  expect(localizeSan('O-O', 'fr')).toBe('O-O');
  expect(localizeSan('Nf3', 'en')).toBe('Nf3');
});

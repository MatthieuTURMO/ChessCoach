import { describe, expect, it } from 'vitest';
import { classifyMove, classifyTree } from '../src/analysis/classify';
import {
  formatScore, playLine, terminalEval, winPercent, winPercentFor,
} from '../src/analysis/evaluation';
import type { PositionEval } from '../src/analysis/evaluation';
import { bestExchangeGain, materialBalance } from '../src/domain/chess/exchange';
import { INITIAL_FEN, playUci, positionKey } from '../src/domain/chess/position';
import { addMove, createTree } from '../src/domain/tree/tree';
import type { Score } from '../src/engine/score';

const cp = (value: number): Score => ({ kind: 'cp', value });
const mate = (value: number): Score => ({ kind: 'mate', value });
/** Lignes « coup:centipions », de la meilleure à la moins bonne. */
const evaluation = (...lines: [string, Score][]): PositionEval => ({
  depth: 16,
  score: lines[0]?.[1] ?? cp(0),
  lines: lines.map(([uci, score]) => ({ score, pv: [uci] })),
});

describe('probabilité de gain', () => {
  it('suit la formule de Lichess', () => {
    expect(winPercent(cp(0))).toBe(50);
    expect(winPercent(cp(100))).toBeCloseTo(59.1, 1);
    expect(winPercent(cp(-100))).toBeCloseTo(40.9, 1);
    expect(winPercent(cp(5000))).toBe(winPercent(cp(1000)));
    expect([winPercent(mate(3)), winPercent(mate(-3)), winPercent(mate(0))]).toEqual([100, 0, 0]);
  });
  it('change de point de vue', () => {
    const blackToMove = playUci(INITIAL_FEN, 'e2e4')!.fen;
    expect(winPercentFor('white', blackToMove, cp(-100))).toBeCloseTo(59.1, 1);
    expect(formatScore(cp(-130), blackToMove)).toBe('+1.3');
    expect(formatScore(cp(-4), INITIAL_FEN)).toBe('0.0');
    expect(formatScore(mate(2), blackToMove)).toBe('-M2');
    expect(formatScore(mate(2), INITIAL_FEN)).toBe('M2');
  });
  it('évalue sans moteur les positions terminées', () => {
    expect(terminalEval('R6k/8/6K1/8/8/8/8/8 b - - 0 1')?.score).toEqual(mate(0));
    expect(terminalEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')?.score).toEqual(cp(0));
    expect(terminalEval(INITIAL_FEN)).toBeNull();
  });
  it('rejoue une ligne jusqu’au premier coup invalide', () => {
    expect(playLine(INITIAL_FEN, ['e2e4', 'e7e5', 'e4e5', 'a7a6']).map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(playLine(INITIAL_FEN, ['e2e4', 'e7e5'], 1)).toHaveLength(1);
  });
});

describe('échanges', () => {
  it('compte les pièces gagnées ou défendues', () => {
    expect(bestExchangeGain('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1')).toBe(3);
    expect(bestExchangeGain('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1')).toBe(0);
    expect(bestExchangeGain('4k3/8/4p3/3r4/4P3/8/8/4K3 w - - 0 1')).toBe(4);
  });
  it('ignore un défenseur cloué', () => {
    // Le pion e6 défend d5, mais il est cloué sur son roi par la tour e1.
    expect(bestExchangeGain('4k3/8/4p3/3n4/8/8/8/3RR1K1 w - - 0 1')).toBe(3);
    // Le pion b7, lui, peut capturer le fou qui le cloue.
    expect(bestExchangeGain('k7/1p6/2n5/8/8/8/6B1/5RK1 w - - 0 1')).toBe(0);
  });
  it('calcule la balance matérielle', () => {
    expect(materialBalance(INITIAL_FEN)).toBe(0);
    expect(materialBalance('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1')).toBe(2);
  });
});

describe('classification', () => {
  const classify = (uci: string, before: PositionEval, after: Score, previousUci = '', fenBefore = INITIAL_FEN) => {
    const fenAfter = playUci(fenBefore, uci)!.fen;
    return classifyMove({ fenBefore, fenAfter, uci, previousUci, before, after: evaluation(['a1a1', after]) });
  };
  const start = evaluation(['e2e4', cp(0)], ['d2d4', cp(0)], ['g1f3', cp(0)]);

  it('applique les seuils sur la perte de probabilité de gain', () => {
    // Après le coup, le score est vu par l'adversaire.
    expect(classify('a2a3', start, cp(15))?.kind).toBe('excellent'); // 1,4 point
    expect(classify('a2a3', start, cp(40))?.kind).toBe('good'); // 3,7
    expect(classify('a2a3', start, cp(70))?.kind).toBe('inaccuracy'); // 6,4
    expect(classify('a2a3', start, cp(130))?.kind).toBe('mistake'); // 11,7
    expect(classify('a2a3', start, cp(200))?.kind).toBe('blunder'); // 17,6
    expect(classify('a2a3', start, mate(1))).toMatchObject({ kind: 'blunder', winLoss: 50, bestUci: 'e2e4' });
  });
  it('ne pénalise pas 300 centipions dans une position déjà gagnée', () => {
    const winning = evaluation(['e2e4', cp(1200)], ['d2d4', cp(1200)]);
    expect(classify('a2a3', winning, cp(-900))?.kind).toBe('excellent');
  });
  it('ne compte aucune perte sur le meilleur coup, ni sur un coup meilleur que prévu', () => {
    expect(classify('e2e4', start, cp(60))).toMatchObject({ kind: 'best', winLoss: 0 });
    expect(classify('a2a3', start, cp(-80))).toMatchObject({ kind: 'excellent', winLoss: 0 });
  });
  it('reconnaît le seul bon coup, sauf une simple reprise', () => {
    const only = evaluation(['e2e4', cp(0)], ['d2d4', cp(-300)]);
    expect(classify('e2e4', only, cp(0))?.kind).toBe('critical');
    expect(classify('e2e4', only, cp(0), 'd5e4')?.kind).toBe('best');
    expect(classify('e2e4', evaluation(['e2e4', cp(0)]), cp(0))?.kind).toBe('best');
  });
  it('ne dramatise pas un mat immédiat', () => {
    const fen = playLine(INITIAL_FEN, ['f2f3', 'e7e5', 'g2g4']).at(-1)!.fen;
    const before = evaluation(['d8h4', mate(1)], ['d7d5', cp(150)]);
    const fenAfter = playUci(fen, 'd8h4')!.fen;
    const after = terminalEval(fenAfter)!;
    expect(classifyMove({ fenBefore: fen, fenAfter, uci: 'd8h4', previousUci: 'g2g4', before, after })?.kind).toBe('best');
  });
  it('reconnaît un sacrifice brillant (mat de Légal)', () => {
    const moves = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6'];
    const fen = playLine(INITIAL_FEN, moves).at(-1)!.fen;
    const before = evaluation(['f3e5', cp(250)], ['h2h3', cp(60)]);
    expect(classify('f3e5', before, cp(-250), 'g7g6', fen)?.kind).toBe('brilliant');
    const alreadyWon = evaluation(['f3e5', cp(950)], ['h2h3', cp(900)]);
    expect(classify('f3e5', alreadyWon, cp(-950), 'g7g6', fen)?.kind).toBe('best');
  });
  it('classe les coups de l’arbre dont les deux positions sont évaluées', () => {
    const first = addMove(createTree(), 'root', 'a2a3', 'game')!;
    const { tree } = addMove(first.tree, first.nodeId, 'e7e5', 'game')!;
    const fen = tree.nodes[first.nodeId]!.fen;
    const verdicts = classifyTree(tree, {
      [positionKey(INITIAL_FEN)]: start,
      [positionKey(fen)]: evaluation(['e7e5', cp(200)]),
    });
    expect(Object.keys(verdicts)).toEqual([first.nodeId]);
    expect(verdicts[first.nodeId]!.kind).toBe('blunder');
  });
});

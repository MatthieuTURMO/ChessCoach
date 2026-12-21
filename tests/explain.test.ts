import { describe, expect, it } from 'vitest';
import { classifyMove } from '../src/analysis/classify';
import { terminalEval } from '../src/analysis/evaluation';
import type { PositionEval } from '../src/analysis/evaluation';
import { playUci, positionFromFen } from '../src/domain/chess/position';
import type { Score } from '../src/engine/score';
import { explainMove, hintFact } from '../src/explain/heuristicProvider';
import { outcome, walkLine } from '../src/explain/line';
import { findTactic, matePattern } from '../src/explain/tactics';
import { describeHint } from '../src/i18n/explain.fr';

const cp = (value: number): Score => ({ kind: 'cp', value });
const mate = (value: number): Score => ({ kind: 'mate', value });
const line = (score: Score, pv: string): PositionEval => ({
  depth: 16, score, lines: [{ score, pv: pv.split(' ') }],
});

/** Explique `uci` ; `reply` est la ligne adverse, `best` celle du meilleur coup. */
function explain(
  fen: string, uci: string,
  reply: [Score, string], best: [Score, string],
  previous: { fen: string; uci: string } | null = null,
) {
  const fenAfter = playUci(fen, uci)!.fen;
  const before = line(...best);
  const after = terminalEval(fenAfter) ?? line(...reply);
  const move = { fenBefore: fen, fenAfter, uci, before, after };
  return explainMove({ ...move, previous, verdict: classifyMove({ ...move, previousUci: previous?.uci ?? '' })! });
}
/** Motif exploité par les Blancs après `uci` joué par les Noirs. */
function tactic(fen: string, moves: string) {
  const steps = walkLine(fen, moves.split(' '), 12);
  const { gain, length } = outcome(steps, 'white');
  return { gain, ...findTactic(steps.slice(0, length), 'white', gain) };
}

describe('bilan matériel', () => {
  it('ne compte pas un échange en cours', () => {
    // Txd5 exd5 : la tour prise au milieu de l'échange ne se compte qu'après la reprise.
    const steps = walkLine('4k3/7p/4p3/3n4/8/8/8/3RK3 w - - 0 1', ['d1d5', 'e6d5', 'e1e2'], 12);
    expect(outcome(steps, 'white')).toEqual({ gain: -2, length: 2 });
    expect(outcome(steps.slice(0, 1), 'white').gain).toBe(0);
  });
});

describe('motifs tactiques', () => {
  it('fourchette', () => {
    expect(tactic('r3k3/7p/8/3N4/8/8/8/6K1 b - - 0 1', 'h7h6 d5c7 e8d7 c7a8')).toMatchObject({
      gain: 5,
      tactic: {
        kind: 'fork',
        piece: { role: 'knight', square: 'c7' },
        targets: [{ role: 'king', square: 'e8' }, { role: 'rook', square: 'a8' }],
      },
    });
  });
  it('fourchette sur une pièce et un pion', () => {
    const before = 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const line = walkLine(before, ['f3e5', 'd8g5', 'c4f7', 'e8d8', 'e1g1', 'g5e5'], 12);
    expect(findTactic(line, 'black', 2).tactic).toMatchObject({
      kind: 'fork', piece: { square: 'g5' }, targets: [{ square: 'e5' }, { square: 'g2' }],
    });
  });
  it('pas de fourchette si la ligne ne l’exploite pas', () => {
    const steps = walkLine('r3k3/7p/8/3N4/8/8/8/6K1 b - - 0 1', ['h7h6', 'd5c7', 'e8d7', 'c7d5'], 12);
    expect(findTactic(steps, 'white', 3).tactic).toBeNull();
  });
  it('enfilade', () => {
    expect(tactic('3q4/7p/8/3k4/8/8/8/R5K1 b - - 0 1', 'h7h6 a1d1 d5e6 d1d8').tactic).toEqual({
      kind: 'skewer', front: { role: 'king', square: 'd5' }, behind: { role: 'queen', square: 'd8' },
    });
  });
  it('clouage', () => {
    expect(
      tactic('r3k3/pp6/2n5/8/3P4/8/8/4KB2 b - - 0 1', 'b7b6 f1b5 e8d7 d4d5 a7a5 b5c6 d7d6 c6a8').tactic,
    ).toEqual({
      kind: 'pin', pinned: { role: 'knight', square: 'c6' }, behind: { role: 'king', square: 'e8' },
    });
  });
  it('attaque à la découverte', () => {
    expect(tactic('3q2k1/7p/8/8/3B4/8/8/3R2K1 b - - 0 1', 'h7h6 d4f6 h6h5 d1d8 g8f7').tactic).toMatchObject({
      kind: 'discovered', attacker: { square: 'd1' }, target: { square: 'd8' },
    });
  });
  it('pièce enfermée', () => {
    expect(tactic('6k1/7p/8/8/8/1P6/b1P5/2K5 b - - 0 1', 'h7h6 c1b2 h6h5 b2a2').tactic).toEqual({
      kind: 'trapped', target: { role: 'bishop', square: 'a2' },
    });
  });
  it('défenseur supprimé', () => {
    expect(
      tactic('6k1/8/2p4p/3n4/8/8/6B1/1R4K1 b - - 0 1', 'h6h5 g2d5 c6d5').tactic,
    ).toBeNull();
    expect(
      tactic('4r1k1/7p/5n2/8/6B1/8/8/4R1K1 b - - 0 1', 'h7h6 e1e8 f6e8').tactic,
    ).toBeNull();
    expect(
      tactic('6k1/7p/5n2/3r4/7B/8/8/3R2K1 b - - 0 1', 'h7h6 h4f6 g8f7 d1d5').tactic,
    ).toMatchObject({
      kind: 'removedDefender', defender: { square: 'f6' }, target: { role: 'rook', square: 'd5' },
    });
  });
  it('déviation', () => {
    // La dame défend d8 ; attirée en e4, elle laisse la tour.
    expect(
      tactic('3r2k1/4q3/7p/8/8/8/8/1B1Q2K1 b - - 0 1', 'h6h5 b1e4 e7e4 d1d8 g8h7').tactic,
    ).toMatchObject({ kind: 'deflection', defender: { square: 'e7' }, target: { square: 'd8' } });
  });
  it('défenseur cloué', () => {
    expect(
      tactic('4k3/7p/4p3/3n4/8/8/8/3RR1K1 b - - 0 1', 'h7h6 d1d5 e8f7').tactic,
    ).toMatchObject({ kind: 'pinnedDefender', defender: { square: 'e6' }, target: { square: 'd5' } });
  });
  it('mat du couloir et mat à l’étouffée', () => {
    const pattern = (fen: string) => matePattern(positionFromFen(fen));
    expect(pattern('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1')).toBe('backRank');
    expect(pattern('6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1')).toBe('smothered');
    expect(pattern('R6k/8/6K1/8/8/8/8/8 b - - 0 1')).toBeNull();
  });
});

describe('explications', () => {
  it('mat permis et mat manqué', () => {
    const allowed = explain('6k1/5ppp/8/6b1/8/8/5PPP/3R2K1 b - - 0 1', 'g5f4', [mate(1), 'd1d8'], [cp(0), 'h7h6']);
    expect(allowed.theme).toBe('tactics');
    expect(allowed.reasons[0]).toMatchObject({ about: 'mistake', motif: 'mateAllowed' });
    expect(allowed.reasons[0]!.text).toBe(
      'Ff4 permet un mat immédiat : Td8#. C’est un mat du couloir : le roi est enfermé derrière ses pions.',
    );
    const missed = explain('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1b1', [cp(-500), 'h7h6'], [mate(1), 'a1a8']);
    expect(missed.reasons).toMatchObject([{ about: 'improvement', motif: 'mateMissed' }]);
  });
  it('menace de mat ignorée', () => {
    const { reasons } = explain('6k1/pp3ppp/8/8/8/8/5PPP/R5K1 b - - 0 1', 'b7b6', [cp(0), 'a1a7'], [cp(0), 'g7g6']);
    expect(reasons.every((r) => r.motif !== 'mateAllowed')).toBe(true);
    const ignored = explain('6k1/1p3ppp/8/8/8/8/5PPP/R5K1 b - - 0 1', 'b7b6', [mate(1), 'a1a8'], [cp(-400), 'g7g6']);
    expect(ignored.reasons[0]!.text).toContain('ne pare pas la menace Ta8#');
  });
  it('pièce laissée en prise', () => {
    const { reasons } = explain(
      '4k3/7p/8/3n4/8/8/8/3RK3 b - - 0 1', 'h7h6', [cp(600), 'd1d5 e8e7 d5e5'], [cp(-200), 'd5f6 e1e2'],
    );
    expect(reasons[0]!.text).toBe(
      'h6 laisse le cavalier d5 en prise : Txd5. Les Noirs perdent un cavalier.',
    );
    expect(reasons[1]).toMatchObject({ about: 'improvement', motif: 'saves' });
  });
  it('échange défavorable : la qualité', () => {
    const { reasons } = explain(
      '4k3/7p/4p3/3n4/8/8/8/3RK3 w - - 0 1', 'd1d5', [cp(400), 'e6d5 e1e2 e8e7'], [cp(150), 'd1d4 e8e7'],
    );
    expect(reasons[0]!.text).toContain('L’échange engagé par Txd5 est défavorable');
    expect(reasons[0]!.text).toContain('Les Blancs perdent la qualité (une tour contre un cavalier).');
  });
  it('une reprise n’est pas un gain', () => {
    const start = '4k3/7p/8/3p4/4P3/8/8/3QK3 b - - 0 1';
    const fen = playUci(start, 'd5e4')!.fen;
    const { reasons } = explain(
      '4k3/7p/2n5/3P4/8/8/8/3RK3 b - - 0 1', 'h7h6', [cp(500), 'd5c6 e8e7'], [cp(0), 'c6e7'],
    );
    expect(reasons[0]!.motif).toBe('materialLost');
    const previous = { fen: '4k3/7p/2n5/3N4/5b2/8/8/3RK3 w - - 0 1', uci: 'd5f4' };
    const after = playUci(previous.fen, previous.uci)!.fen;
    expect(hintFact(after, ['c6e5'], cp(0), previous).motif).not.toBe('recaptures');
    const taken = { fen, uci: 'd1d8' };
    const black = playUci(taken.fen, taken.uci)!.fen;
    // Dd8+ ne prend rien : la capture du roi en d8 est un vrai gain.
    expect(hintFact(black, ['e8d8'], cp(900), taken).motif).toBe('materialWon');
    const trade = { fen: '3qk3/7p/8/8/8/8/8/3QK3 w - - 0 1', uci: 'd1d8' };
    expect(hintFact(playUci(trade.fen, trade.uci)!.fen, ['e8d8'], cp(100), trade)).toEqual({
      motif: 'recaptures', role: 'queen',
    });
  });
  it('raison positionnelle et thème d’ouverture', () => {
    const { theme, reasons } = explain(
      'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      'e1e2', [cp(90), 'g8f6 d2d3 d7d6'], [cp(30), 'e1g1 g8f6 d2d3'],
    );
    expect(theme).toBe('opening');
    expect(reasons.map((r) => r.motif)).toEqual(['losesCastling', 'castles']);
  });
  it('n’annonce pas un pion qui va être repris', () => {
    const start = 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const pv = 'f3d4 e5d4 d2d3 g8f6 e1g1 d7d5 e4d5 f8e7'.split(' ');
    expect(hintFact(start, pv, cp(60), null).motif).not.toBe('materialWon');
  });
  it('ignore aussi ce pion provisoire dans la ligne de référence', () => {
    const { reasons } = explain(
      'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'f3e5',
      [cp(150), 'd8g5 c4f7 e8d8 e1g1 g5e5 c2c3 d4e6 d2d3 e5f6 f7h5'],
      [cp(40), 'e1g1 d4f3 d1f3 d8f6 f3g3 c7c6 d2d4 e5d4 b1d2 f6g6'],
    );
    expect(reasons[0]!.text).toBe(
      'Cxe5 permet Dg5. Fourchette : la dame g5 attaque à la fois le cavalier e5 et le pion g2. Les Blancs perdent un cavalier contre deux pions.',
    );
  });
  it('avoue l’absence de raison simple', () => {
    const { reasons } = explain(
      '4k3/pppp1ppp/8/8/8/8/PPPP1PPP/4K3 w - - 0 1', 'a2a3', [cp(80), 'a7a6 b2b3'], [cp(0), 'h2h3 a7a6'],
    );
    expect(reasons.map((r) => r.motif)).toEqual(['unclear']);
  });
  it('pat et mat donné', () => {
    const stalemate = explain('7k/8/6K1/5Q2/8/8/8/8 w - - 0 1', 'f5f7', [cp(0), ''], [mate(1), 'f5f8']);
    expect(stalemate.reasons.map((r) => r.motif)).toEqual(['stalemate', 'mateMissed']);
    const checkmate = explain('7k/8/6K1/5Q2/8/8/8/8 w - - 0 1', 'f5f8', [cp(0), ''], [mate(1), 'f5f8']);
    expect(checkmate.reasons.map((r) => r.text)).toEqual(['Df8# fait échec et mat.']);
  });
  it('l’indice ne révèle pas le coup', () => {
    const fact = hintFact('r3k3/8/8/3N4/8/8/8/6K1 w - - 0 1', ['d5c7', 'e8d7', 'c7a8'], cp(500), null);
    expect(describeHint(fact)).toBe('Cherche une fourchette.');
  });
});

describe('variante en cause', () => {
  it('montre la fourchette permise au coup où elle apparaît', () => {
    const { reasons } = explain(
      'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'f3e5',
      [cp(150), 'd8g5 c4f7 e8d8 e1g1 g5e5 c2c3 d4e6 d2d3 e5f6 f7h5'],
      [cp(40), 'e1g1 d4f3 d1f3 d8f6 f3g3 c7c6 d2d4 e5d4 b1d2 f6g6'],
    );
    // La ligne commence par le coup joué ; Dg5 est le deuxième coup.
    expect(reasons[0]!.demo).toMatchObject({
      line: 'played',
      focus: 1,
      marks: [
        { color: 'red', from: 'g5', to: 'e5' },
        { color: 'red', from: 'g5', to: 'g2' },
      ],
    });
    expect(reasons[0]!.demo!.moves.slice(0, 2)).toEqual(['f3e5', 'd8g5']);
  });
  it('montre la prise juste avant qu’elle soit jouée', () => {
    const { reasons } = explain(
      '4k3/7p/8/3n4/8/8/8/3RK3 b - - 0 1', 'h7h6', [cp(600), 'd1d5 e8e7 d5e5'], [cp(-200), 'd5f6 e1e2'],
    );
    expect(reasons[0]!.demo).toMatchObject({ line: 'played', focus: 0, marks: [{ from: 'd5', to: 'd5' }] });
    // Sauver le cavalier est un constat positionnel : rien à montrer.
    expect(reasons[1]!.demo).toBeUndefined();
  });
  it('montre le mat permis et le mat manqué', () => {
    const allowed = explain('6k1/5ppp/8/6b1/8/8/5PPP/3R2K1 b - - 0 1', 'g5f4', [mate(1), 'd1d8'], [cp(0), 'h7h6']);
    expect(allowed.reasons[0]!.demo).toMatchObject({
      line: 'played', moves: ['g5f4', 'd1d8'], focus: 1, marks: [{ color: 'red', from: 'g8', to: 'g8' }],
    });
    const missed = explain('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1b1', [cp(-500), 'h7h6'], [mate(1), 'a1a8']);
    expect(missed.reasons[0]!.demo).toMatchObject({ line: 'best', moves: ['a1a8'], focus: 0 });
  });
  it('pas de variante pour une raison positionnelle', () => {
    const { reasons } = explain(
      'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
      'e1e2', [cp(90), 'g8f6 d2d3 d7d6'], [cp(30), 'e1g1 g8f6 d2d3'],
    );
    expect(reasons.every((r) => r.demo === undefined)).toBe(true);
  });
});

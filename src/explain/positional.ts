import { pawnAttacks } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import { SquareSet } from 'chessops/squareSet';
import type { Color, Square } from 'chessops/types';
import { makeSquare } from 'chessops/util';
import { PIECE_VALUE } from '../domain/chess/exchange';
import { attacksFrom, materialFor, other, pieceAt, threatOn, withTurn } from './line';
import type { Step } from './line';
import type { Fact } from './types';

// Constats vérifiables sur l'échiquier. Ils décrivent ce que fait un coup, sans
// prétendre que c'est la raison exacte de l'évaluation du moteur.

export type Phase = 'opening' | 'middlegame' | 'endgame';

const fileOf = (sq: Square) => sq % 8;
const rankOf = (sq: Square) => Math.floor(sq / 8);
/** Rangée vue par `color`, de 0 (la sienne) à 7. */
const ownRank = (sq: Square, color: Color) => (color === 'white' ? rankOf(sq) : 7 - rankOf(sq));
const fileName = (sq: Square) => makeSquare(sq)[0]!;

const HOME: Record<Color, { knight: Square[]; bishop: Square[]; queen: Square }> = {
  white: { knight: [1, 6], bishop: [2, 5], queen: 3 },
  black: { knight: [57, 62], bishop: [58, 61], queen: 59 },
};
const CENTER: readonly Square[] = [27, 28, 35, 36];
const isCentral = (sq: Square) => CENTER.includes(sq);
const centerDistance = (sq: Square) =>
  Math.max(Math.abs(fileOf(sq) - 3.5), Math.abs(rankOf(sq) - 3.5));

export function phaseOf(pos: Chess): Phase {
  let pieces = 0;
  for (const [, { role }] of pos.board) if (role !== 'pawn') pieces += PIECE_VALUE[role];
  if (pieces <= 26) return 'endgame';
  return pos.fullmoves <= 10 && pieces >= 46 ? 'opening' : 'middlegame';
}

function undeveloped(pos: Chess, color: Color): number {
  return (['knight', 'bishop'] as const)
    .flatMap((role) => HOME[color][role].map((sq) => pos.board.pieces(color, role).has(sq)))
    .filter(Boolean).length;
}

const pawnsOn = (pos: Chess, color: Color, file: number) =>
  pos.board.pieces(color, 'pawn').intersect(SquareSet.fromFile(file));

function isPassed(pos: Chess, sq: Square, color: Color): boolean {
  return ![...pos.board.pieces(other(color), 'pawn')].some(
    (enemy) =>
      Math.abs(fileOf(enemy) - fileOf(sq)) <= 1 && ownRank(enemy, color) > ownRank(sq, color),
  );
}

const neighbours = (pos: Chess, sq: Square, color: Color) =>
  [...pos.board.pieces(color, 'pawn')].filter((p) => Math.abs(fileOf(p) - fileOf(sq)) === 1);

const isIsolated = (pos: Chess, sq: Square, color: Color) => neighbours(pos, sq, color).length === 0;

/** Plus aucun pion voisin ne peut le soutenir, et sa case d'avance est contrôlée par un pion. */
function isBackward(pos: Chess, sq: Square, color: Color): boolean {
  const side = neighbours(pos, sq, color);
  if (side.length === 0 || side.some((p) => ownRank(p, color) <= ownRank(sq, color))) return false;
  const front = sq + (color === 'white' ? 8 : -8);
  return pawnAttacks(color, front).intersects(pos.board.pieces(other(color), 'pawn'));
}

const hasPair = (pos: Chess, color: Color) => pos.board.pieces(color, 'bishop').size() >= 2;
const castlingRights = (pos: Chess, color: Color) =>
  pos.castles.castlingRights.intersects(SquareSet.backrank(color));
const isCastling = (step: Step) =>
  step.role === 'king' && Math.abs(fileOf(step.from) - fileOf(step.to)) === 2;

/** Pièces (hors pions) de `color` que l'adversaire gagnerait en jouant maintenant. */
function inDanger(pos: Chess, color: Color): Square[] {
  return [...pos.board[color]].filter(
    (sq) => pos.board.getRole(sq) !== 'pawn' && threatOn(pos, sq, other(color)) > 0,
  );
}

const mostValuable = (pos: Chess, squares: Square[]) =>
  squares.sort(
    (a, b) => PIECE_VALUE[pos.board.getRole(b)!] - PIECE_VALUE[pos.board.getRole(a)!],
  )[0];

/** Mat en un que `by` jouerait si c'était à lui ; null sinon. */
export function mateThreat(pos: Chess, by: Color): { from: Square; to: Square } | null {
  const turned = withTurn(pos, by);
  if (!turned) return null;
  for (const [from, dests] of turned.allDests()) {
    for (const to of dests) {
      const promotes = turned.board.getRole(from) === 'pawn' && ownRank(to, by) === 7;
      const next = turned.clone();
      next.play({ from, to, promotion: promotes ? 'queen' : undefined });
      if (next.isCheckmate()) return { from, to };
    }
  }
  return null;
}

/** Ce que le coup apporte, du plus concret au plus général. */
export function assets(step: Step): Fact[] {
  const { before, after, color, from, to, role, captured } = step;
  const facts: Fact[] = [];
  const phase = phaseOf(before);
  const enemy = other(color);

  if (!after.isCheck() && mateThreat(after, color)) facts.push({ motif: 'threatensMate' });

  if (!before.isCheck()) {
    const stillInDanger = inDanger(after, color);
    const saved = inDanger(before, color).filter(
      (sq) => !stillInDanger.includes(sq === from ? to : sq),
    );
    const best = mostValuable(before, saved);
    // Si autre chose reste en prise, le coup n'a pas vraiment réglé le problème.
    if (best !== undefined && stillInDanger.length === 0) {
      facts.push({ motif: 'saves', piece: pieceAt(before, best), moved: best === from });
    }
  }

  if (isCastling(step)) facts.push({ motif: 'castles' });

  if (!after.isCheck()) {
    const attacked = [...attacksFrom(after, to).intersect(after.board[enemy])].filter((sq) => {
      const target = after.board.getRole(sq)!;
      // Une pièce qui peut prendre l'attaquant se voit proposer un échange.
      if (attacksFrom(after, sq).has(to)) return false;
      return target !== 'pawn' && target !== 'king' &&
        threatOn(after, sq, color) > 0 && threatOn(before, sq, color) === 0;
    });
    const best = mostValuable(after, attacked);
    if (best !== undefined && threatOn(after, to, enemy) === 0) {
      facts.push({ motif: 'attacks', piece: pieceAt(after, best) });
    }
  }

  if (phase === 'endgame') {
    const enemyKing = after.board.kingOf(enemy)!;
    const onlyPawns = after.board.occupied.diff(after.board.pawn).size() === 2;
    if (role === 'king' && onlyPawns && inOpposition(to, enemyKing)) {
      facts.push({ motif: 'opposition' });
    } else if (role === 'king' && !before.isCheck() && centerDistance(to) < centerDistance(from)) {
      facts.push({ motif: 'kingActive' });
    }
  }

  if (role === 'pawn' && isPassed(after, to, color) && (ownRank(to, color) >= 4 || phase === 'endgame')) {
    facts.push({ motif: 'passedPawn', square: makeSquare(to) });
  }
  if (phase === 'opening') {
    if (
      (role === 'knight' || role === 'bishop') &&
      HOME[color][role].includes(from) && !captured
    ) {
      facts.push({ motif: 'develops', piece: pieceAt(after, to) });
    }
    if (role === 'pawn' && isCentral(to) && !captured) facts.push({ motif: 'center', square: makeSquare(to) });
  }
  if (role === 'rook' && fileOf(from) !== fileOf(to) && pawnsOn(after, color, fileOf(to)).isEmpty()) {
    const semi = pawnsOn(after, enemy, fileOf(to)).nonEmpty();
    facts.push({ motif: 'openFile', file: fileName(to), semi });
  }
  if (role === 'rook' && ownRank(to, color) === 6 && ownRank(from, color) !== 6) {
    facts.push({ motif: 'seventhRank' });
  }
  if (captured === 'bishop' && role === 'knight' && hasPair(after, color) && hasPair(before, enemy)) {
    facts.push({ motif: 'bishopPairWon' });
  }
  if (
    captured && captured !== 'pawn' && PIECE_VALUE[captured] === PIECE_VALUE[role] &&
    materialFor(before, color) >= 3 && threatOn(after, to, enemy) > 0
  ) {
    facts.push({ motif: 'simplifies' });
  }
  if (phase !== 'opening' && role !== 'king' && role !== 'pawn' && !captured) {
    const reach = (pos: Chess, sq: Square) => attacksFrom(pos, sq).diff(pos.board[color]).size();
    if (reach(after, to) >= reach(before, from) + 4) {
      facts.push({ motif: 'activates', piece: pieceAt(after, to) });
    }
  }
  return facts;
}

function inOpposition(a: Square, b: Square): boolean {
  const files = Math.abs(fileOf(a) - fileOf(b));
  const ranks = Math.abs(rankOf(a) - rankOf(b));
  return (files === 0 && ranks === 2) || (ranks === 0 && files === 2);
}

/**
 * Ce que le coup abîme. `line` commence par ce coup : une structure se juge après
 * la reprise éventuelle, pas au milieu de l'échange.
 */
export function drawbacks(line: readonly Step[]): Fact[] {
  const step = line[0];
  if (!step) return [];
  const { before, after, color, from, to, role, captured } = step;
  const facts: Fact[] = [];
  const phase = phaseOf(before);
  const enemy = other(color);

  if (
    phase !== 'endgame' && !isCastling(step) &&
    castlingRights(before, color) && !castlingRights(after, color)
  ) {
    facts.push({ motif: 'losesCastling' });
  }

  const king = before.board.kingOf(color)!;
  const sheltered = ownRank(king, color) === 0 && fileOf(king) !== 3 && fileOf(king) !== 4;
  if (
    phase !== 'endgame' && role === 'pawn' && sheltered && !before.isCheck() &&
    ownRank(from, color) === 1 && Math.abs(fileOf(from) - fileOf(king)) <= 1 &&
    before.board.queen.intersects(before.board[enemy])
  ) {
    facts.push({ motif: 'kingShield', square: makeSquare(to) });
  }

  if (phase === 'opening' && !captured && !before.isCheck()) {
    const waiting = undeveloped(before, color);
    if (role === 'queen' && from === HOME[color].queen && waiting >= 3) {
      facts.push({ motif: 'earlyQueen' });
    }
    if (
      (role === 'knight' || role === 'bishop') && waiting >= 2 &&
      !HOME[color][role].includes(from) && threatOn(before, from, enemy) === 0
    ) {
      facts.push({ motif: 'samePieceTwice', piece: pieceAt(before, from) });
    }
  }
  if (role === 'knight' && phase !== 'endgame' && !captured && [0, 7].includes(fileOf(to))) {
    facts.push({ motif: 'knightOnRim', square: makeSquare(to) });
  }

  const [, reply, recapture] = line;
  const traded = reply?.captured && reply.to === to;
  const settled = traded && recapture?.to === to ? recapture.after : traded ? reply.after : after;
  if (hasPair(before, color) && !hasPair(settled, color) && hasPair(settled, enemy)) {
    facts.push({ motif: 'bishopPairLost' });
  }
  facts.push(...pawnWeaknesses(before, settled, color));
  const passed = (pos: Chess) =>
    [...pos.board.pieces(enemy, 'pawn')].filter((sq) => isPassed(pos, sq, enemy));
  const newPassed = passed(settled).find((sq) => !passed(before).includes(sq));
  if (newPassed !== undefined) {
    facts.push({ motif: 'passedPawnAllowed', square: makeSquare(newPassed) });
  }
  return facts;
}

function pawnWeaknesses(before: Chess, after: Chess, color: Color): Fact[] {
  const facts: Fact[] = [];
  for (let file = 0; file < 8; file++) {
    const doubled = pawnsOn(after, color, file).size();
    if (doubled >= 2 && doubled > pawnsOn(before, color, file).size()) {
      facts.push({ motif: 'doubledPawns', file: 'abcdefgh'[file]! });
    }
  }
  const find = (test: typeof isIsolated) => {
    const known = [...before.board.pieces(color, 'pawn')].filter((sq) => test(before, sq, color));
    return [...after.board.pieces(color, 'pawn')].find(
      (sq) => test(after, sq, color) && !known.some((k) => fileOf(k) === fileOf(sq)),
    );
  };
  const isolated = find(isIsolated);
  if (isolated !== undefined) facts.push({ motif: 'isolatedPawn', square: makeSquare(isolated) });
  const backward = find(isBackward);
  if (backward !== undefined) facts.push({ motif: 'backwardPawn', square: makeSquare(backward) });
  return facts;
}


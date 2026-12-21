import { between } from 'chessops/attacks';
import type { Chess } from 'chessops/chess';
import type { Color, Role, Square } from 'chessops/types';
import { PIECE_VALUE, exchangeGain } from '../domain/chess/exchange';
import { attacksFrom, other, pieceAt, threatOn, xrays } from './line';
import type { Step } from './line';
import type { HangingCause, MatePattern, Tactic } from './types';

// Un motif n'est retenu que si la suite de la ligne l'exploite réellement :
// une fourchette sans prise derrière n'explique rien.

/** Le roi passe avant tout pour un clouage ou une enfilade. */
const worth = (role: Role) => (role === 'king' ? 100 : PIECE_VALUE[role]);

/** La prise de la pièce restée sur `square`, si elle arrive dans la suite. */
function laterCapture(later: readonly Step[], square: Square, by: Color): Step | null {
  for (const step of later) {
    if (step.color === by && step.to === square) return step.captured ? step : null;
    if (step.from === square || step.to === square) return null;
  }
  return null;
}

function enemies(pos: Chess, by: Color): Square[] {
  return [...pos.board[other(by)]];
}

function fork(step: Step, later: readonly Step[]): Tactic | null {
  const { after, to, color } = step;
  const forker = after.board.getRole(to)!;
  const targets = [...attacksFrom(after, to).intersect(after.board[other(color)])].filter((sq) => {
    const role = after.board.getRole(sq)!;
    return worth(role) > PIECE_VALUE[forker] || threatOn(after, sq, color) > 0;
  });
  const exploited = targets.some((sq) => laterCapture(later, sq, color)?.from === to);
  const isPawn = (sq: Square) => after.board.getRole(sq) === 'pawn';
  if (targets.length < 2 || !exploited || targets.every(isPawn)) return null;
  targets.sort((a, b) => worth(after.board.getRole(b)!) - worth(after.board.getRole(a)!));
  return { kind: 'fork', piece: pieceAt(after, to), targets: targets.slice(0, 3).map((sq) => pieceAt(after, sq)) };
}

function skewer(step: Step, later: readonly Step[]): Tactic | null {
  const { after, to, color } = step;
  for (const { front, behind } of xrays(after, to)) {
    const a = after.board.get(front)!;
    const b = after.board.get(behind)!;
    if (a.color === color || b.color === color || b.role === 'pawn') continue;
    if (worth(a.role) < worth(b.role)) continue;
    if (later[0]?.from !== front) continue;
    if (laterCapture(later, behind, color)?.from !== to) continue;
    return { kind: 'skewer', front: pieceAt(after, front), behind: pieceAt(after, behind) };
  }
  return null;
}

function pin(step: Step, later: readonly Step[]): Tactic | null {
  const { after, color } = step;
  for (const slider of after.board[color]) {
    for (const { front, behind } of xrays(after, slider)) {
      const a = after.board.get(front)!;
      const b = after.board.get(behind)!;
      if (a.color === color || b.color === color || a.role === 'pawn') continue;
      if (worth(b.role) <= worth(a.role)) continue;
      if (!laterCapture(later, front, color)) continue;
      return { kind: 'pin', pinned: pieceAt(after, front), behind: pieceAt(after, behind) };
    }
  }
  return null;
}

function discovered(step: Step, later: readonly Step[]): Tactic | null {
  const { before, after, from, to, color } = step;
  for (const slider of after.board[color]) {
    if (slider === to || !before.board[color].has(slider)) continue;
    const opened = attacksFrom(after, slider)
      .diff(attacksFrom(before, slider))
      .intersect(after.board[other(color)]);
    for (const target of opened) {
      if (!between(slider, target).has(from)) continue;
      const role = after.board.getRole(target)!;
      if (role === 'pawn') continue;
      if (role !== 'king' && laterCapture(later, target, color)?.from !== slider) continue;
      return { kind: 'discovered', attacker: pieceAt(after, slider), target: pieceAt(after, target) };
    }
  }
  return null;
}

function trapped(step: Step, later: readonly Step[]): Tactic | null {
  const { after, color } = step;
  if (after.isCheck()) return null;
  const dests = after.allDests();
  for (const square of enemies(after, color)) {
    const role = after.board.getRole(square)!;
    if (role === 'pawn' || role === 'king' || threatOn(after, square, color) === 0) continue;
    // Prise sur place ou après une fuite inutile.
    const flight = later[0]?.from === square ? later[0].to : square;
    const rest = flight === square ? later : later.slice(1);
    if (!laterCapture(rest, flight, color)) continue;
    const escapes = [...(dests.get(square) ?? [])].some((dest) => {
      const next = after.clone();
      const captured = after.board.getRole(dest);
      next.play({ from: square, to: dest });
      return exchangeGain(next, dest) <= (captured ? PIECE_VALUE[captured] : 0);
    });
    if (!escapes) return { kind: 'trapped', target: pieceAt(after, square) };
  }
  return null;
}

/** Défenseur supprimé, attiré ailleurs ou chargé de deux tâches. */
function lostDefender(step: Step, later: readonly Step[]): Tactic | null {
  const { before, to, color, captured } = step;
  const reply = later[0];
  const taken = captured !== null && before.board.occupied.has(to);
  const deflected = reply?.to === to ? reply.from : null;
  for (const defender of [deflected, taken ? to : null]) {
    if (defender === null || !before.board[other(color)].has(defender)) continue;
    const rest = defender === deflected ? later.slice(1) : later;
    for (const target of attacksFrom(before, defender).intersect(before.board[other(color)])) {
      if (target === to || before.board.getRole(target) === 'king') continue;
      const capture = laterCapture(rest, target, color);
      if (!capture || threatOn(before, target, color) > 0) continue;
      const pieces = { defender: pieceAt(before, defender), target: pieceAt(before, target) };
      if (defender !== deflected) return { kind: 'removedDefender', ...pieces };
      return { kind: captured ? 'overload' : 'deflection', ...pieces };
    }
  }
  return null;
}

/** La pièce prise par ce coup était en prise. */
function hanging(step: Step): Tactic | null {
  const { before, after, to, color, captured } = step;
  if (!captured || !before.board.occupied.has(to) || exchangeGain(before, to) === 0) return null;
  const target = pieceAt(before, to);
  const recaptures = [...after.allDests()].filter(([, dests]) => dests.has(to));
  if (!after.isCheck() && recaptures.length === 0) {
    const pinned = [...after.board[other(color)]].find((sq) => attacksFrom(after, sq).has(to));
    if (pinned !== undefined && after.board.getRole(pinned) !== 'king') {
      return { kind: 'pinnedDefender', target, defender: pieceAt(after, pinned) };
    }
  }
  return { kind: 'hanging', target, defended: recaptures.length > 0 };
}

/** Coups du camp gagnant examinés : plus loin, le motif n'a plus de lien avec le coup. */
const MAX_MOVES = 3;

/**
 * Motif qui explique le gain de `gain` points par `color` dans la ligne.
 * `steps` s'arrête au moment où le gain est acquis.
 */
export function findTactic(
  steps: readonly Step[],
  color: Color,
  gain: number,
): { tactic: Tactic | null; via: string | null } {
  const { tactic, via } = locateTactic(steps, color, gain);
  return { tactic, via };
}

/** Comme `findTactic`, avec en plus l'indice dans `steps` du coup qui crée le motif. */
export function locateTactic(
  steps: readonly Step[],
  color: Color,
  gain: number,
): { tactic: Tactic | null; via: string | null; at: number } {
  const first = steps.findIndex((step) => step.color === color);
  const opening = steps[first];
  if (!opening) return { tactic: null, via: null, at: -1 };
  const simple = hanging(opening);
  // Si le coup joué vient de prendre sur cette case, sa prise compte dans l'échange.
  const previous = steps[first - 1];
  const paid = previous?.to === opening.to && previous.captured ? PIECE_VALUE[previous.captured] : 0;
  const simpleGain = exchangeGain(opening.before, opening.to) - paid;
  if (simple && simpleGain >= gain) return { tactic: simple, via: null, at: first };
  for (let i = first; i < Math.min(steps.length, first + 2 * MAX_MOVES); i += 2) {
    const later = steps.slice(i + 1);
    for (const detect of [skewer, fork, discovered, lostDefender, pin, trapped]) {
      const tactic = detect(steps[i]!, later);
      if (tactic) return { tactic, via: i === first ? null : steps[i]!.san, at: i };
    }
  }
  // À un pion près, la prise reste la bonne explication.
  return { tactic: simpleGain >= Math.max(1, gain - 1) ? simple : null, via: null, at: first };
}

/** En quoi le coup joué a rendu possible la prise de `target`. */
export function hangingCause(played: Step, target: Square): HangingCause {
  if (target === played.to) return played.captured ? 'exchanged' : 'moved';
  const by = other(played.color);
  if (threatOn(played.before, target, by) > 0) return 'ignored';
  if (attacksFrom(played.before, played.from).has(target)) return 'abandoned';
  return 'other';
}

export function matePattern(pos: Chess): MatePattern | null {
  if (!pos.isCheckmate()) return null;
  const king = pos.board.kingOf(pos.turn)!;
  const around = attacksFrom(pos, king);
  const own = pos.board[pos.turn];
  const checkers = [...pos.ctx().checkers];
  const checker = checkers.length === 1 ? checkers[0]! : null;
  if (checker === null) return null;
  const role = pos.board.getRole(checker)!;
  if (role === 'knight' && around.diff(own).isEmpty()) return 'smothered';
  const backRank = pos.turn === 'white' ? 0 : 7;
  const rankOf = (sq: Square) => Math.floor(sq / 8);
  const front = [...around].filter((sq) => rankOf(sq) !== rankOf(king));
  if (
    rankOf(king) === backRank &&
    rankOf(checker) === backRank &&
    (role === 'rook' || role === 'queen') &&
    front.filter((sq) => own.has(sq)).length >= 2 &&
    front.every((sq) => own.has(sq) || pos.kingAttackers(sq, other(pos.turn), pos.board.occupied).nonEmpty())
  ) {
    return 'backRank';
  }
  return null;
}

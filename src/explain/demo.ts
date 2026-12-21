import type { Chess } from 'chessops/chess';
import type { Color, Square } from 'chessops/types';
import { makeSquare, parseSquare } from 'chessops/util';
import type { Shape } from '../domain/tree/types';
import { other, outcome, xrays } from './line';
import type { Step } from './line';
import { locateTactic } from './tactics';
import type { About, Demo, Fact, Tactic } from './types';

// Variante qui montre une raison sur l'échiquier : la ligne du moteur, le coup
// où le motif apparaît et les cases à mettre en évidence. Seules les raisons
// tirées de la ligne (matériel, mat, promotion) en ont une ; les constats
// positionnels se voient déjà sur la position du coup.

type Brush = Shape['color'];

const arrow = (color: Brush, from: string, to: string): Shape => ({ color, from, to });
const circle = (color: Brush, square: string): Shape => ({ color, from: square, to: square });

function tacticMarks(tactic: Tactic, step: Step, main: Brush): Shape[] {
  switch (tactic.kind) {
    case 'fork':
      return tactic.targets.map((target) => arrow(main, tactic.piece.square, target.square));
    case 'skewer':
      return [arrow(main, makeSquare(step.to), tactic.behind.square), circle('yellow', tactic.front.square)];
    case 'pin': {
      const pinned = parseSquare(tactic.pinned.square)!;
      const slider = sliderBehind(step.after, step.color, pinned, parseSquare(tactic.behind.square)!);
      return [
        ...(slider === null ? [] : [arrow(main, makeSquare(slider), tactic.behind.square)]),
        circle(main, tactic.pinned.square),
      ];
    }
    case 'discovered':
      return [arrow(main, tactic.attacker.square, tactic.target.square)];
    case 'trapped':
      return [circle(main, tactic.target.square)];
    case 'removedDefender':
    case 'deflection':
    case 'overload':
      return [circle('yellow', tactic.defender.square), circle(main, tactic.target.square)];
    case 'pinnedDefender':
      return [circle(main, tactic.target.square), circle('yellow', tactic.defender.square)];
    case 'hanging':
      return [circle(main, tactic.target.square)];
  }
}

/** Pièce de `color` qui cloue `pinned` sur `behind`. */
function sliderBehind(pos: Chess, color: Color, pinned: Square, behind: Square): Square | null {
  for (const slider of pos.board[color]) {
    if (xrays(pos, slider).some((ray) => ray.front === pinned && ray.behind === behind)) return slider;
  }
  return null;
}

/** Une prise se montre juste avant d'être jouée : la flèche du coup suivant la désigne. */
const beforeCapture = (tactic: Tactic | null) =>
  tactic === null || tactic.kind === 'hanging' || tactic.kind === 'pinnedDefender';

function materialDemo(steps: readonly Step[], color: Color, main: Brush) {
  const { gain, length } = outcome(steps, color);
  const { tactic, at } = locateTactic(steps.slice(0, length), color, gain);
  const step = steps[at];
  if (!step) return null;
  if (beforeCapture(tactic)) {
    const marks = tactic ? tacticMarks(tactic, step, main) : step.captured ? [circle(main, makeSquare(step.to))] : [];
    return { focus: Math.max(0, at - 1), marks };
  }
  return { focus: at, marks: tacticMarks(tactic!, step, main) };
}

function focusOf(fact: Fact, steps: readonly Step[], main: Brush): Omit<Demo, 'line' | 'moves'> | null {
  switch (fact.motif) {
    case 'materialLost':
    case 'materialWon': {
      const color = fact.motif === 'materialLost' ? other(steps[0]!.color) : steps[0]!.color;
      return materialDemo(steps, color, main);
    }
    case 'mateAllowed':
    case 'mateMissed': {
      const last = steps.length - 1;
      const mated = steps[last]?.after;
      if (!mated?.isCheckmate()) return null;
      return { focus: last, marks: [circle(main, makeSquare(mated.board.kingOf(mated.turn)!))] };
    }
    case 'promotes':
    case 'promotionAllowed': {
      const focus = steps.findIndex((step) => step.promotion && step.san === fact.san);
      return focus < 0 ? null : { focus, marks: [circle(main, makeSquare(steps[focus]!.to))] };
    }
    default:
      return null;
  }
}

/**
 * Variante à montrer pour une raison. `played` part de la position avant le coup
 * commenté et commence par lui ; `best` part de la même position.
 */
export function demoFor(
  fact: Fact,
  about: About,
  lines: { played: readonly Step[]; best: readonly Step[] },
): Demo | null {
  const line = about === 'improvement' ? 'best' : 'played';
  const steps = lines[line];
  if (steps.length === 0) return null;
  const found = focusOf(fact, steps, about === 'mistake' ? 'red' : 'green');
  if (!found) return null;
  // Montrer un coup déjà sur l'échiquier n'apprend rien.
  if (line === 'played' && found.focus === 0 && steps.length === 1) return null;
  return { line, moves: steps.map((step) => step.uci), ...found };
}

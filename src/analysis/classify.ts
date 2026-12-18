import { CLASSIFICATION } from '../config/classification';
import { bestExchangeGain, materialBalance } from '../domain/chess/exchange';
import { positionKey, turnOf } from '../domain/chess/position';
import type { GameTree, MoveNode, NodeId } from '../domain/tree/types';
import { winPercent, winPercentFor } from './evaluation';
import type { PositionEval } from './evaluation';

export type MoveClass =
  | 'brilliant'
  | 'critical'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface MoveVerdict {
  kind: MoveClass;
  /** Points de probabilité de gain perdus par le joueur, entre 0 et 100. */
  winLoss: number;
  bestUci: string;
}

export interface MoveToClassify {
  fenBefore: string;
  fenAfter: string;
  uci: string;
  /** Coup précédent, pour reconnaître une simple reprise. */
  previousUci: string;
  before: PositionEval;
  after: PositionEval;
}

/** null si la position de départ n'a aucun coup évalué. */
export function classifyMove(move: MoveToClassify): MoveVerdict | null {
  const { before, after, fenBefore, fenAfter, uci } = move;
  const best = before.lines[0];
  const bestUci = best?.pv[0];
  if (!best || !bestUci) return null;

  const isBest = uci === bestUci;
  const winBefore = winPercent(best.score);
  const winAfter = winPercentFor(turnOf(fenBefore), fenAfter, after.score);
  // Les deux positions sont évaluées séparément : sur le meilleur coup, un écart
  // n'est que du bruit entre deux recherches.
  const winLoss = isBest ? 0 : Math.max(0, winBefore - winAfter);
  const verdict = (kind: MoveClass): MoveVerdict => ({ kind, winLoss, bestUci });

  if (winLoss >= CLASSIFICATION.blunder) return verdict('blunder');
  if (winLoss >= CLASSIFICATION.mistake) return verdict('mistake');
  if (winLoss >= CLASSIFICATION.inaccuracy) return verdict('inaccuracy');
  if (winLoss >= CLASSIFICATION.excellent) return verdict('good');
  if (isBrilliant(move, winBefore, winAfter)) return verdict('brilliant');
  if (!isBest) return verdict('excellent');
  return verdict(isCritical(move, winBefore) ? 'critical' : 'best');
}

function isBrilliant(move: MoveToClassify, winBefore: number, winAfter: number): boolean {
  const { maxWinBefore, minWinAfter, minSacrifice } = CLASSIFICATION.brilliant;
  if (winAfter < minWinAfter) return false;
  // « Déjà gagnée » se juge sur le deuxième choix : le sacrifice lui-même peut gagner.
  const alternative = move.before.lines[1];
  if ((alternative ? winPercent(alternative.score) : winBefore) > maxWinBefore) return false;
  return sacrificedMaterial(move.fenBefore, move.fenAfter) >= minSacrifice;
}

/** Ce que l'adversaire peut gagner par échange, moins ce que le coup a capturé. */
function sacrificedMaterial(fenBefore: string, fenAfter: string): number {
  const sign = turnOf(fenBefore) === 'white' ? 1 : -1;
  const captured = sign * (materialBalance(fenAfter) - materialBalance(fenBefore));
  return bestExchangeGain(fenAfter) - captured;
}

function isCritical(move: MoveToClassify, winBefore: number): boolean {
  const second = move.before.lines[1];
  if (!second) return false; // Un seul coup légal : aucun mérite.
  if (move.after.lines.length === 0) return false; // Mat immédiat : « meilleur » suffit.
  const isRecapture =
    move.previousUci !== '' && move.previousUci.slice(2, 4) === move.uci.slice(2, 4);
  return !isRecapture && winBefore - winPercent(second.score) >= CLASSIFICATION.criticalGap;
}

export type EvalsByPosition = Readonly<Record<string, PositionEval>>;

export function classifyNode(
  tree: GameTree,
  node: MoveNode,
  evals: EvalsByPosition,
): MoveVerdict | null {
  const parent = node.parentId === null ? undefined : tree.nodes[node.parentId];
  if (!parent) return null;
  const before = evals[positionKey(parent.fen)];
  const after = evals[positionKey(node.fen)];
  if (!before || !after) return null;
  return classifyMove({
    fenBefore: parent.fen,
    fenAfter: node.fen,
    uci: node.uci,
    previousUci: parent.uci,
    before,
    after,
  });
}

/** Verdict de chaque coup dont les deux positions sont évaluées. */
export function classifyTree(
  tree: GameTree,
  evals: EvalsByPosition,
): Record<NodeId, MoveVerdict> {
  const verdicts: Record<NodeId, MoveVerdict> = {};
  for (const node of Object.values(tree.nodes)) {
    const verdict = classifyNode(tree, node, evals);
    if (verdict) verdicts[node.id] = verdict;
  }
  return verdicts;
}

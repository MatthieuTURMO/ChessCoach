import { getNode } from './tree';
import type { GameTree, MoveNode, NodeId } from './types';

export interface MoveToken {
  kind: 'move';
  id: NodeId;
  /** « 12. », « 12… » ou vide quand le numéro est évident. */
  label: string;
}
export interface VariationToken {
  kind: 'variation';
  tokens: LineToken[];
}
export type LineToken = MoveToken | VariationToken;

export type NotationRow =
  | { kind: 'moves'; number: number; white?: NodeId; black?: NodeId }
  | { kind: 'variations'; lines: LineToken[][] }
  | { kind: 'comment'; id: NodeId };

const isWhiteMove = (node: MoveNode) => node.ply % 2 === 1;
const moveNumber = (node: MoveNode) => Math.ceil(node.ply / 2);

/** Ligne principale en deux colonnes, variantes intercalées après le coup concerné. */
export function notationRows(tree: GameTree): NotationRow[] {
  const rows: NotationRow[] = [];
  let open: Extract<NotationRow, { kind: 'moves' }> | null = null;
  let parent = getNode(tree, tree.rootId);
  if (parent.comment) rows.push({ kind: 'comment', id: parent.id });
  while (parent.children[0] !== undefined) {
    const [mainId, ...alternatives] = parent.children as [NodeId, ...NodeId[]];
    const node = getNode(tree, mainId);
    if (isWhiteMove(node)) {
      open = { kind: 'moves', number: moveNumber(node), white: mainId };
      rows.push(open);
    } else if (open) {
      open.black = mainId;
      open = null;
    } else {
      rows.push({ kind: 'moves', number: moveNumber(node), black: mainId });
    }
    if (node.comment) {
      rows.push({ kind: 'comment', id: mainId });
      open = null;
    }
    if (alternatives.length > 0) {
      rows.push({ kind: 'variations', lines: alternatives.map((id) => lineTokens(tree, id)) });
      open = null;
    }
    parent = node;
  }
  return rows;
}

function lineTokens(tree: GameTree, startId: NodeId): LineToken[] {
  const tokens: LineToken[] = [];
  let node = getNode(tree, startId);
  let forceNumber = true;
  for (;;) {
    const label = isWhiteMove(node)
      ? `${moveNumber(node)}.`
      : forceNumber
        ? `${moveNumber(node)}…`
        : '';
    tokens.push({ kind: 'move', id: node.id, label });
    const parent = node.id === startId ? null : getNode(tree, node.parentId!);
    const alternatives = parent ? parent.children.slice(1) : [];
    for (const id of alternatives) {
      tokens.push({ kind: 'variation', tokens: lineTokens(tree, id) });
    }
    forceNumber = alternatives.length > 0 || Boolean(node.comment);
    const next = node.children[0];
    if (next === undefined) return tokens;
    node = getNode(tree, next);
  }
}

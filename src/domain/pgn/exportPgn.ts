import { ChildNode, Node as PgnNode, makeComment, makePgn } from 'chessops/pgn';
import type { PgnNodeData } from 'chessops/pgn';
import { parseSquare } from 'chessops/util';
import { INITIAL_FEN, gameStatus } from '../chess/position';
import type { SquareName } from '../chess/position';
import { resultFromStatus } from '../game/result';
import type { GameResult } from '../game/result';
import { getNode, lineEnd, pathTo } from '../tree/tree';
import type { GameTree, MoveNode, NodeId } from '../tree/types';

export function pgnResult(result: GameResult | null): string {
  if (!result) return '*';
  if (result.winner === null) return '1/2-1/2';
  return result.winner === 'white' ? '1-0' : '0-1';
}

/** Résultat enregistré, sinon celui de la position finale de la ligne principale. */
export function treeResult(tree: GameTree): string {
  const recorded = tree.headers['Result'];
  if (recorded && recorded !== '*') return recorded;
  const fens = pathTo(tree, lineEnd(tree, tree.rootId)).map((n) => n.fen);
  return pgnResult(resultFromStatus(gameStatus(fens)));
}

/**
 * PGN complet : en-têtes, variantes, commentaires, annotations, dessins et horloges.
 * `opening` remplace l'ouverture d'origine : le code et le nom restent ainsi cohérents.
 */
export function exportPgn(tree: GameTree, opening?: { eco: string; name: string } | null): string {
  const { Event, Site, Date: date, Round, White, Black, Result: _result, ...others } = tree.headers;
  const headers = new Map<string, string>([
    ['Event', Event ?? '?'],
    ['Site', Site ?? '?'],
    ['Date', date ?? '????.??.??'],
    ['Round', Round ?? '-'],
    ['White', White ?? '?'],
    ['Black', Black ?? '?'],
    ['Result', treeResult(tree)],
    ...Object.entries(others),
  ]);
  if (opening) {
    headers.set('ECO', opening.eco);
    headers.set('Opening', opening.name);
  }
  if (tree.initialFen !== INITIAL_FEN) {
    headers.set('SetUp', '1');
    headers.set('FEN', tree.initialFen);
  }

  const moves = new PgnNode<PgnNodeData>();
  const stack: { id: NodeId; target: PgnNode<PgnNodeData> }[] = [{ id: tree.rootId, target: moves }];
  while (stack.length > 0) {
    const { id, target } = stack.pop()!;
    for (const childId of getNode(tree, id).children) {
      const node = getNode(tree, childId);
      const child = new ChildNode<PgnNodeData>({
        san: node.san,
        nags: [...node.nags],
        comments: commentsOf(node),
      });
      target.children.push(child);
      stack.push({ id: childId, target: child });
    }
  }
  return makePgn({ headers, comments: commentsOf(getNode(tree, tree.rootId)), moves });
}

function commentsOf(node: MoveNode): string[] {
  const text = makeComment({
    text: node.comment?.trim() || undefined,
    shapes: node.shapes.map(({ color, from, to }) => ({
      color,
      from: parseSquare(from as SquareName),
      to: parseSquare(to as SquareName),
    })),
    clock: node.clockMs === undefined ? undefined : node.clockMs / 1000,
  });
  return text ? [text] : [];
}

/** Texte de la variante contenant `id`, de son premier coup à sa fin : « 1... c5 2. Nf3 ». */
export function lineText(tree: GameTree, id: NodeId): string {
  const path = pathTo(tree, id).slice(1);
  const start =
    path.findLast((n) => getNode(tree, n.parentId!).children[0] !== n.id) ?? path[0];
  if (!start) return '';
  return pathTo(tree, lineEnd(tree, id))
    .filter((n) => n.ply >= start.ply)
    .map((n, index) => {
      const number = Math.ceil(n.ply / 2);
      if (n.ply % 2 === 1) return `${number}. ${n.san}`;
      return index === 0 ? `${number}... ${n.san}` : n.san;
    })
    .join(' ');
}

export function pgnFileName(tree: GameTree): string {
  const { White, Black, Date: date } = tree.headers;
  const name = [White, Black, date].filter((part) => part && !part.includes('?')).join('-');
  return `${name.replace(/[^\p{L}\p{N}.-]+/gu, '_') || 'partie'}.pgn`;
}

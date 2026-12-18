import type { Chess } from 'chessops/chess';
import { emptyHeaders, parseComment, parsePgn } from 'chessops/pgn';
import type { Game, Node as PgnNode, PgnNodeData } from 'chessops/pgn';
import { makeSquare } from 'chessops/util';
import { INITIAL_FEN, playSanOn, positionFromFen } from '../chess/position';
import { createTree } from '../tree/tree';
import type { GameTree, MoveNode, NodeId, Shape } from '../tree/types';

export interface PgnImport {
  games: GameTree[];
  /** Parties ignorées : variante de jeu non gérée, position de départ invalide ou vide. */
  rejected: number;
  /** Parties dont une ligne a été coupée à un coup illégal ou illisible. */
  truncated: number;
}

/** La ligne principale devient la partie originale, le reste des variantes. */
export function importPgn(text: string): PgnImport {
  const result: PgnImport = { games: [], rejected: 0, truncated: 0 };
  for (const game of parsePgn(text.replace(/^\uFEFF/, ''), emptyHeaders)) {
    const built = buildTree(game);
    if (!built) {
      if (game.headers.size > 0 || text.trim()) result.rejected++;
      continue;
    }
    result.games.push(built.tree);
    if (built.truncated) result.truncated++;
  }
  return result;
}

const isStandardChess = (variant: string | undefined) =>
  !variant || /^(chess|standard|normal|classical|from position)$/i.test(variant.trim());

function buildTree(game: Game<PgnNodeData>): { tree: GameTree; truncated: boolean } | null {
  const { headers } = game;
  if (game.moves.children.length === 0 && headers.size === 0) return null;
  if (!isStandardChess(headers.get('Variant'))) return null;

  let tree: GameTree;
  let start: Chess;
  try {
    const { FEN, SetUp: _setUp, ...kept } = Object.fromEntries(headers);
    tree = createTree(FEN ?? INITIAL_FEN, kept);
    start = positionFromFen(tree.initialFen);
  } catch {
    return null;
  }

  // L'arbre est construit sur place, puis figé : plus rapide que des copies successives.
  const nodes: Record<NodeId, Mutable<MoveNode>> = {
    root: { ...tree.nodes['root']!, ...annotations(game.comments) },
  };
  let nextId = tree.nextId;
  let truncated = false;
  const stack: { from: PgnNode<PgnNodeData>; parentId: NodeId; pos: Chess }[] = [
    { from: game.moves, parentId: 'root', pos: start },
  ];
  while (stack.length > 0) {
    const { from, parentId, pos } = stack.pop()!;
    const parent = nodes[parentId]!;
    from.children.forEach((child, index) => {
      const childPos = pos.clone() as Chess;
      const played = playSanOn(childPos, child.data.san);
      if (!played) {
        truncated = true;
        return;
      }
      const existing = parent.children.find((id) => nodes[id]!.uci === played.uci);
      const id = existing ?? `n${nextId++}`;
      if (!existing) {
        parent.children = [...parent.children, id];
        nodes[id] = {
          ...played,
          id,
          parentId,
          children: [],
          ply: parent.ply + 1,
          origin: index === 0 && parent.origin === 'game' ? 'game' : 'user',
          nags: child.data.nags ?? [],
          ...annotations([...(child.data.startingComments ?? []), ...(child.data.comments ?? [])]),
        };
      }
      stack.push({ from: child, parentId: id, pos: childPos });
    });
  }
  return { tree: { ...tree, nodes, nextId }, truncated };
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

function annotations(
  comments: readonly string[] = [],
): Pick<MoveNode, 'comment' | 'clockMs'> & { shapes: Shape[] } {
  const parsed = comments.map(parseComment);
  const comment = parsed.map((c) => c.text).filter(Boolean).join(' ');
  const clock = parsed.findLast((c) => c.clock !== undefined)?.clock;
  return {
    shapes: parsed.flatMap((c) =>
      c.shapes.map(({ color, from, to }) => ({
        color,
        from: makeSquare(from),
        to: makeSquare(to),
      })),
    ),
    ...(comment && { comment }),
    ...(clock !== undefined && { clockMs: Math.round(clock * 1000) }),
  };
}

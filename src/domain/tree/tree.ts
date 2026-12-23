import { INITIAL_FEN, normalizeFen, playUci, plyOf } from '../chess/position';
import type { GameTree, MoveNode, MoveOrigin, NodeId, Shape } from './types';

// Toutes les opérations sont pures : elles renvoient un nouvel arbre et
// partagent les nœuds inchangés avec l'ancien.

export function createTree(
  fen: string = INITIAL_FEN,
  headers: Readonly<Record<string, string>> = {},
): GameTree {
  const initialFen = normalizeFen(fen);
  const root: MoveNode = {
    id: 'root',
    parentId: null,
    children: [],
    uci: '',
    san: '',
    fen: initialFen,
    ply: plyOf(initialFen),
    origin: 'game',
    nags: [],
    shapes: [],
  };
  return { rootId: root.id, initialFen, nodes: { root }, headers, nextId: 1 };
}

export function getNode(tree: GameTree, id: NodeId): MoveNode {
  const node = tree.nodes[id];
  if (!node) throw new Error(`Nœud inconnu : ${id}`);
  return node;
}

export interface AddMoveResult {
  tree: GameTree;
  nodeId: NodeId;
  created: boolean;
}

/**
 * Ajoute un coup, ou renvoie l'enfant existant si ce coup est déjà dans l'arbre.
 * Le coup joué dans la partie passe devant les variantes ajoutées avant lui.
 */
export function addMove(
  tree: GameTree,
  parentId: NodeId,
  uci: string,
  origin: MoveOrigin,
): AddMoveResult | null {
  const parent = getNode(tree, parentId);
  const played = playUci(parent.fen, uci);
  if (!played) return null;
  const existing = parent.children.find((id) => getNode(tree, id).uci === played.uci);
  if (existing) {
    const node = getNode(tree, existing);
    if (origin === 'user' || node.origin === 'game') {
      return { tree, nodeId: existing, created: false };
    }
    const children = [existing, ...parent.children.filter((id) => id !== existing)];
    const nodes = {
      ...tree.nodes,
      [existing]: { ...node, origin },
      [parentId]: { ...parent, children },
    };
    return { tree: { ...tree, nodes }, nodeId: existing, created: false };
  }

  const id = `n${tree.nextId}`;
  const node: MoveNode = {
    id,
    parentId,
    children: [],
    ...played,
    ply: parent.ply + 1,
    origin,
    nags: [],
    shapes: [],
  };
  return {
    tree: {
      ...tree,
      nextId: tree.nextId + 1,
      nodes: {
        ...tree.nodes,
        [id]: node,
        [parentId]: {
          ...parent,
          children: origin === 'game' ? [id, ...parent.children] : [...parent.children, id],
        },
      },
    },
    nodeId: id,
    created: true,
  };
}

/** Nœuds déjà présents en suivant `ucis` à partir de `from`, jusqu'au premier absent. */
export function lineNodes(tree: GameTree, from: NodeId, ucis: readonly string[]): MoveNode[] {
  const found: MoveNode[] = [];
  let node = getNode(tree, from);
  for (const uci of ucis) {
    const next = node.children.map((id) => getNode(tree, id)).find((n) => n.uci === uci);
    if (!next) break;
    found.push(next);
    node = next;
  }
  return found;
}

/** Vrai si toute la suite de coups existe déjà à partir de `from`. */
export const hasLine = (tree: GameTree, from: NodeId, ucis: readonly string[]): boolean =>
  lineNodes(tree, from, ucis).length === ucis.length;

/** De la racine au nœud, les deux inclus. */
export function pathTo(tree: GameTree, id: NodeId): MoveNode[] {
  const path: MoveNode[] = [];
  for (let cur: NodeId | null = id; cur !== null; ) {
    const node = getNode(tree, cur);
    path.push(node);
    cur = node.parentId;
  }
  return path.reverse();
}

/** Dernier nœud atteint en suivant toujours la suite principale. */
export function lineEnd(tree: GameTree, from: NodeId): NodeId {
  let node = getNode(tree, from);
  while (node.children[0] !== undefined) node = getNode(tree, node.children[0]);
  return node.id;
}

/** Nœuds de la partie réellement jouée, racine incluse, quel que soit l'ordre des variantes. */
export function gameLine(tree: GameTree): MoveNode[] {
  const line = [getNode(tree, tree.rootId)];
  for (;;) {
    const next = line
      .at(-1)!
      .children.map((id) => getNode(tree, id))
      .find((n) => n.origin === 'game');
    if (!next) return line;
    line.push(next);
  }
}

/** Dernière position de la partie originale sur le chemin menant à `id`. */
export function lastGameAncestor(tree: GameTree, id: NodeId): NodeId {
  return pathTo(tree, id).findLast((n) => n.origin === 'game')!.id;
}

/** Variante voisine (même position de départ) ; boucle aux extrémités. */
export function siblingOf(tree: GameTree, id: NodeId, step: 1 | -1): NodeId {
  const { parentId } = getNode(tree, id);
  if (parentId === null) return id;
  const siblings = getNode(tree, parentId).children;
  const index = siblings.indexOf(id) + step;
  return siblings[(index + siblings.length) % siblings.length]!;
}

/** Fait remonter d'un cran la variante contenant `id`. */
export function promoteVariation(tree: GameTree, id: NodeId): GameTree {
  const node = pathTo(tree, id).findLast(
    (n) => n.parentId !== null && getNode(tree, n.parentId).children[0] !== n.id,
  );
  if (!node) return tree;
  const parent = getNode(tree, node.parentId!);
  const children = [...parent.children];
  const index = children.indexOf(node.id);
  [children[index - 1], children[index]] = [children[index]!, children[index - 1]!];
  return { ...tree, nodes: { ...tree.nodes, [parent.id]: { ...parent, children } } };
}

/** Place toute la ligne menant à `id` en ligne principale. */
export function promoteToMainline(tree: GameTree, id: NodeId): GameTree {
  const nodes = { ...tree.nodes };
  for (const node of pathTo(tree, id)) {
    if (node.parentId === null) continue;
    const parent = nodes[node.parentId]!;
    if (parent.children[0] === node.id) continue;
    nodes[parent.id] = {
      ...parent,
      children: [node.id, ...parent.children.filter((c) => c !== node.id)],
    };
  }
  return { ...tree, nodes };
}

/** Supprime un coup et tout ce qui le suit. La racine n'est jamais supprimée. */
export function deleteFrom(tree: GameTree, id: NodeId): GameTree {
  const { parentId } = getNode(tree, id);
  if (parentId === null) return tree;
  const nodes = { ...tree.nodes };
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop()!;
    stack.push(...getNode(tree, current).children);
    delete nodes[current];
  }
  const parent = getNode(tree, parentId);
  nodes[parentId] = { ...parent, children: parent.children.filter((c) => c !== id) };
  return { ...tree, nodes };
}

function patchNode(tree: GameTree, id: NodeId, patch: Partial<MoveNode>): GameTree {
  return { ...tree, nodes: { ...tree.nodes, [id]: { ...getNode(tree, id), ...patch } } };
}

export const setClock = (tree: GameTree, id: NodeId, clockMs: number) =>
  patchNode(tree, id, { clockMs });

export const setComment = (tree: GameTree, id: NodeId, comment: string) =>
  patchNode(tree, id, { comment: comment || undefined });

export function setShapes(tree: GameTree, id: NodeId, shapes: readonly Shape[]): GameTree {
  if (shapes.length === 0 && getNode(tree, id).shapes.length === 0) return tree;
  return patchNode(tree, id, { shapes });
}

export const setHeader = (tree: GameTree, name: string, value: string): GameTree => ({
  ...tree,
  headers: { ...tree.headers, [name]: value },
});

/** Annotations de qualité du coup (!, ?, !!, ??, !?, ?!) : une seule à la fois. */
const isQualityNag = (nag: number) => nag >= 1 && nag <= 6;

export function toggleNag(tree: GameTree, id: NodeId, nag: number): GameTree {
  const { nags } = getNode(tree, id);
  if (nags.includes(nag)) return patchNode(tree, id, { nags: nags.filter((n) => n !== nag) });
  const kept = isQualityNag(nag) ? nags.filter((n) => !isQualityNag(n)) : nags;
  return patchNode(tree, id, { nags: [...kept, nag] });
}

/** Vrai si le coup est sur la ligne principale, du début jusqu'à lui. */
export function isOnMainline(tree: GameTree, id: NodeId): boolean {
  return pathTo(tree, id).every(
    (n) => n.parentId === null || getNode(tree, n.parentId).children[0] === n.id,
  );
}

export function deleteAfter(tree: GameTree, id: NodeId): GameTree {
  return getNode(tree, id).children.reduce(deleteFrom, tree);
}

/** Coups UCI de la racine au nœud, au format attendu par le moteur. */
export function movesTo(tree: GameTree, id: NodeId): string[] {
  return pathTo(tree, id).slice(1).map((n) => n.uci);
}

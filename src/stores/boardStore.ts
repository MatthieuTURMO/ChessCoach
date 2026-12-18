import { create } from 'zustand';
import type { Color } from '../domain/chess/position';
import {
  addMove, createTree, deleteFrom, getNode, lastGameAncestor, lineEnd, setClock, siblingOf,
} from '../domain/tree/tree';
import type { GameTree, MoveOrigin, NodeId } from '../domain/tree/types';

interface InsertOptions {
  origin: MoveOrigin;
  clockMs?: number;
  /** Afficher le nouveau coup. */
  follow: boolean;
}

/** L'arbre affiché et la position courante. Les règles de la partie sont dans gameStore. */
export interface BoardState {
  tree: GameTree;
  currentId: NodeId;
  orientation: Color;
  /** Renvoie l'identifiant du coup, ou null s'il est illégal. */
  insertMove(parentId: NodeId, uci: string, options: InsertOptions): NodeId | null;
  /** Supprime un coup et sa suite, puis affiche la position précédente. */
  removeFrom(id: NodeId): void;
  goTo(id: NodeId): void;
  goToStart(): void;
  goToEnd(): void;
  previous(): void;
  next(): void;
  switchVariation(step: 1 | -1): void;
  backToGame(): void;
  flip(): void;
  reset(orientation: Color): void;
}

export const useBoardStore = create<BoardState>()((set, get) => ({
  tree: createTree(),
  currentId: 'root',
  orientation: 'white',

  insertMove(parentId, uci, { origin, clockMs, follow }) {
    const result = addMove(get().tree, parentId, uci, origin);
    if (!result) return null;
    const tree =
      clockMs !== undefined && result.created
        ? setClock(result.tree, result.nodeId, clockMs)
        : result.tree;
    set(follow ? { tree, currentId: result.nodeId } : { tree });
    return result.nodeId;
  },
  removeFrom: (id) =>
    set(({ tree }) => ({
      tree: deleteFrom(tree, id),
      currentId: getNode(tree, id).parentId ?? id,
    })),
  goTo: (id) => set({ currentId: id }),
  goToStart: () => set(({ tree }) => ({ currentId: tree.rootId })),
  goToEnd: () => set(({ tree, currentId }) => ({ currentId: lineEnd(tree, currentId) })),
  previous: () =>
    set(({ tree, currentId }) => ({
      currentId: getNode(tree, currentId).parentId ?? currentId,
    })),
  next: () =>
    set(({ tree, currentId }) => ({
      currentId: getNode(tree, currentId).children[0] ?? currentId,
    })),
  switchVariation: (step) =>
    set(({ tree, currentId }) => ({ currentId: siblingOf(tree, currentId, step) })),
  backToGame: () =>
    set(({ tree, currentId }) => ({ currentId: lastGameAncestor(tree, currentId) })),
  flip: () =>
    set(({ orientation }) => ({ orientation: orientation === 'white' ? 'black' : 'white' })),
  reset: (orientation) => set({ tree: createTree(), currentId: 'root', orientation }),
}));

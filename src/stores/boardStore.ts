import { create } from 'zustand';
import type { Color } from '../domain/chess/position';
import {
  addMove, createTree, gameLine, getNode, lastGameAncestor, lineEnd, siblingOf,
} from '../domain/tree/tree';
import type { GameTree, NodeId } from '../domain/tree/types';

interface BoardState {
  tree: GameTree;
  currentId: NodeId;
  orientation: Color;
  playMove(uci: string): void;
  goTo(id: NodeId): void;
  goToStart(): void;
  goToEnd(): void;
  previous(): void;
  next(): void;
  switchVariation(step: 1 | -1): void;
  backToGame(): void;
  flip(): void;
  reset(): void;
}

export const useBoardStore = create<BoardState>()((set, get) => ({
  tree: createTree(),
  currentId: 'root',
  orientation: 'white',

  playMove(uci) {
    const { tree, currentId } = get();
    // Prolonger la partie depuis son dernier coup ; partout ailleurs, c'est une variante.
    const origin = gameLine(tree).at(-1)!.id === currentId ? 'game' : 'user';
    const result = addMove(tree, currentId, uci, origin);
    if (result) set({ tree: result.tree, currentId: result.nodeId });
  },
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
  reset: () => set({ tree: createTree(), currentId: 'root' }),
}));

import { create } from 'zustand';
import type { Color } from '../domain/chess/position';
import type { BoardKind } from '../domain/game/game';
import {
  addMove, createTree, deleteAfter, deleteFrom, getNode, lastGameAncestor, lineEnd,
  promoteToMainline, promoteVariation, setClock, setComment, setHeader, setShapes, siblingOf,
  toggleNag,
} from '../domain/tree/tree';
import type { GameTree, MoveOrigin, NodeId, Shape } from '../domain/tree/types';

interface InsertOptions {
  origin: MoveOrigin;
  clockMs?: number;
  /** Afficher le nouveau coup. */
  follow: boolean;
  /** Ajouter ce coup à l'historique d'annulation. */
  record: boolean;
}

interface Snapshot {
  tree: GameTree;
  currentId: NodeId;
}

/** Identifie la partie ouverte dans la base de données. */
export interface Session {
  id: string;
  createdAt: number;
}

export interface OpenBoard {
  kind: BoardKind;
  tree: GameTree;
  orientation: Color;
  currentId?: NodeId;
  /** Absente pour une nouvelle partie. */
  session?: Session;
}

/** L'arbre affiché et la position courante. Les règles de la partie sont dans gameStore. */
export interface BoardState extends Snapshot {
  kind: BoardKind;
  session: Session;
  orientation: Color;
  past: readonly Snapshot[];
  future: readonly Snapshot[];

  open(board: OpenBoard): void;
  /** Fin d'une partie : enregistre le résultat et fige les coups joués. */
  closeGame(result: string): void;
  /** Renvoie l'identifiant du coup, ou null s'il est illégal. */
  insertMove(parentId: NodeId, uci: string, options: InsertOptions): NodeId | null;
  /** Ajoute une ligne comme variante, sans changer la position affichée. */
  insertLine(parentId: NodeId, ucis: readonly string[]): void;
  /** Supprime un coup et sa suite, puis affiche la position précédente. */
  remove(id: NodeId): void;
  removeAfter(id: NodeId): void;
  promote(id: NodeId): void;
  makeMainline(id: NodeId): void;
  comment(id: NodeId, text: string): void;
  annotate(id: NodeId, nag: number): void;
  draw(id: NodeId, shapes: readonly Shape[]): void;
  undoEdit(): void;
  redoEdit(): void;

  goTo(id: NodeId): void;
  goToStart(): void;
  goToEnd(): void;
  previous(): void;
  next(): void;
  switchVariation(step: 1 | -1): void;
  backToGame(): void;
  flip(): void;
}

const HISTORY_LIMIT = 200;

const newSession = (): Session => ({ id: crypto.randomUUID(), createdAt: Date.now() });

export const useBoardStore = create<BoardState>()((set, get) => {
  /** Saisies regroupées : taper un commentaire s'annule en une fois. */
  let lastEdit = '';

  function edit(tree: GameTree, currentId = get().currentId, group = '') {
    const { tree: before, currentId: from, past } = get();
    if (tree === before) return;
    const merge = group !== '' && group === lastEdit;
    lastEdit = group;
    set({
      tree,
      currentId,
      ...(!merge && {
        past: [...past.slice(1 - HISTORY_LIMIT), { tree: before, currentId: from }],
      }),
      future: [],
    });
  }

  function navigate(to: (state: BoardState) => NodeId) {
    lastEdit = '';
    set((state) => ({ currentId: to(state) }));
  }

  /** Si la position affichée a disparu, on affiche `fallback`. */
  const stillShown = (tree: GameTree, fallback: NodeId) =>
    tree.nodes[get().currentId] ? get().currentId : fallback;

  return {
    kind: 'free',
    session: newSession(),
    tree: createTree(),
    currentId: 'root',
    orientation: 'white',
    past: [],
    future: [],

    open({ kind, tree, orientation, currentId = tree.rootId, session = newSession() }) {
      lastEdit = '';
      set({ kind, tree, orientation, currentId, session, past: [], future: [] });
    },
    closeGame: (result) =>
      set(({ tree }) => ({ tree: setHeader(tree, 'Result', result), past: [], future: [] })),

    insertMove(parentId, uci, { origin, clockMs, follow, record }) {
      const result = addMove(get().tree, parentId, uci, origin);
      if (!result) return null;
      const tree =
        clockMs !== undefined && result.created
          ? setClock(result.tree, result.nodeId, clockMs)
          : result.tree;
      const currentId = follow ? result.nodeId : get().currentId;
      if (record && result.created) edit(tree, currentId);
      else {
        lastEdit = '';
        set({ tree, currentId });
      }
      return result.nodeId;
    },
    insertLine(parentId, ucis) {
      let { tree } = get();
      let id = parentId;
      for (const uci of ucis) {
        const result = addMove(tree, id, uci, 'user');
        if (!result) break;
        tree = result.tree;
        id = result.nodeId;
      }
      edit(tree);
    },
    remove(id) {
      const parentId = getNode(get().tree, id).parentId;
      if (parentId === null) return;
      const tree = deleteFrom(get().tree, id);
      edit(tree, stillShown(tree, parentId));
    },
    removeAfter(id) {
      const tree = deleteAfter(get().tree, id);
      edit(tree, stillShown(tree, id));
    },
    promote: (id) => edit(promoteVariation(get().tree, id)),
    makeMainline: (id) => edit(promoteToMainline(get().tree, id)),
    comment: (id, text) => edit(setComment(get().tree, id, text), undefined, `comment:${id}`),
    annotate: (id, nag) => edit(toggleNag(get().tree, id, nag)),
    draw: (id, shapes) => edit(setShapes(get().tree, id, shapes)),

    undoEdit() {
      const { past, future, tree, currentId } = get();
      const previous = past.at(-1);
      if (!previous) return;
      lastEdit = '';
      set({ ...previous, past: past.slice(0, -1), future: [...future, { tree, currentId }] });
    },
    redoEdit() {
      const { past, future, tree, currentId } = get();
      const next = future.at(-1);
      if (!next) return;
      lastEdit = '';
      set({ ...next, past: [...past, { tree, currentId }], future: future.slice(0, -1) });
    },

    goTo: (id) => navigate(() => id),
    goToStart: () => navigate(({ tree }) => tree.rootId),
    goToEnd: () => navigate(({ tree, currentId }) => lineEnd(tree, currentId)),
    previous: () =>
      navigate(({ tree, currentId }) => getNode(tree, currentId).parentId ?? currentId),
    next: () =>
      navigate(({ tree, currentId }) => getNode(tree, currentId).children[0] ?? currentId),
    switchVariation: (step) =>
      navigate(({ tree, currentId }) => siblingOf(tree, currentId, step)),
    backToGame: () => navigate(({ tree, currentId }) => lastGameAncestor(tree, currentId)),
    flip: () =>
      set(({ orientation }) => ({ orientation: orientation === 'white' ? 'black' : 'white' })),
  };
});

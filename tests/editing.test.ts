import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/db/database';
import { importPgn } from '../src/domain/pgn/importPgn';
import { addMove, createTree, gameLine, getNode, hasLine, movesTo } from '../src/domain/tree/tree';
import type { Bot } from '../src/engine/BotPlayer';
import { useBoardStore } from '../src/stores/boardStore';
import { canDelete, createGameStore, useGameStore } from '../src/stores/gameStore';
import {
  deleteSavedGame, flushSave, openSavedGame, saveImportedGames, startAutosave,
} from '../src/stores/library';

const board = () => useBoardStore.getState();
const line = () => movesTo(board().tree, board().currentId).join(' ');
const flush = () => new Promise((resolve) => setTimeout(resolve));
const openFree = () => useGameStore.getState().openBoard('free', createTree());
const play = (...ucis: string[]) => ucis.forEach((uci) => useGameStore.getState().playMove(uci));

/** Robot factice dont les réponses sont déclenchées par le test. */
function trainingGame(fen?: string) {
  const replies: ((uci: string) => void)[] = [];
  const bot: Bot = {
    newGame() {},
    chooseMove: () => new Promise((resolve) => void replies.push(resolve)),
    evaluate: async () => ({ kind: 'cp', value: 0 }),
  };
  const store = createGameStore(bot);
  store.getState().start({ mode: 'training', playerColor: 'white', levelId: 1, timeControl: null }, fen);
  const reply = async (uci: string) => {
    replies.at(-1)!(uci);
    await flush();
  };
  return { store, state: store.getState, reply, replies };
}

describe('annuler et refaire', () => {
  beforeEach(openFree);

  it('rejoue chaque modification de l’arbre', () => {
    play('e2e4', 'e7e5');
    const e5 = board().currentId;
    board().annotate(e5, 4);
    board().draw(e5, [{ color: 'green', from: 'g1', to: 'f3' }]);
    board().remove(e5);
    expect(line()).toBe('e2e4');
    const { undoEdit, redoEdit } = useGameStore.getState();
    undoEdit();
    expect(getNode(board().tree, e5)).toMatchObject({ nags: [4], shapes: [{ to: 'f3' }] });
    expect(line()).toBe('e2e4 e7e5');
    undoEdit();
    undoEdit();
    expect(getNode(board().tree, e5)).toMatchObject({ nags: [], shapes: [] });
    redoEdit();
    expect(getNode(board().tree, e5).nags).toEqual([4]);
    board().goToStart();
    play('d2d4');
    expect(board().future).toEqual([]);
  });
  it('garde plusieurs flèches par pièce et les efface d’un coup', () => {
    const drawn = [
      { color: 'green', from: 'g1', to: 'f3' },
      { color: 'blue', from: 'g1', to: 'h3' },
      { color: 'red', from: 'g1', to: 'g1' },
    ] as const;
    const shapes = () => getNode(board().tree, 'root').shapes;
    board().draw('root', drawn);
    expect(shapes()).toEqual(drawn);
    board().draw('root', []);
    expect(shapes()).toEqual([]);
    // Effacer une position sans dessin n'ajoute rien à l'historique.
    board().draw('root', []);
    expect(board().past).toHaveLength(2);
  });
  it('regroupe la frappe d’un commentaire', () => {
    play('e2e4');
    const id = board().currentId;
    for (const text of ['B', 'Bo', 'Bon']) board().comment(id, text);
    useGameStore.getState().undoEdit();
    expect(getNode(board().tree, id).comment).toBeUndefined();
    expect(line()).toBe('e2e4');
  });
  it('n’enregistre ni la navigation ni un coup déjà présent', () => {
    play('e2e4');
    board().goToStart();
    play('e2e4');
    expect(board().past).toHaveLength(1);
  });
  it('supprime la suite en restant sur une position existante', () => {
    play('e2e4', 'e7e5', 'g1f3');
    const e4 = gameLine(board().tree)[1]!.id;
    board().removeAfter(e4);
    expect(line()).toBe('e2e4');
  });
});

describe('contre le robot', () => {
  it('annule mon coup avec la réponse du robot, puis les rétablit', async () => {
    const g = trainingGame();
    g.state().playMove('e2e4');
    await g.reply('e7e5');
    g.state().undoEdit();
    expect(line()).toBe('');
    g.state().redoEdit();
    expect(line()).toBe('e2e4 e7e5');
  });
  it('rétablit un coup repris par erreur', async () => {
    const g = trainingGame();
    g.state().playMove('e2e4');
    await g.reply('e7e5');
    g.state().undo();
    expect(line()).toBe('');
    g.state().undoEdit();
    expect(line()).toBe('e2e4 e7e5');
  });
  it('ignore la réponse si la position a été supprimée entre-temps', async () => {
    const g = trainingGame();
    g.state().playMove('e2e4');
    board().remove(board().currentId);
    await g.reply('e7e5');
    expect(Object.keys(board().tree.nodes)).toEqual(['root']);
    expect(g.state().botStatus).toBe('idle');
  });
  it('part d’une position donnée, le robot jouant s’il a le trait', async () => {
    const fen = '4k3/8/8/8/3q4/8/8/R3K3 b Q - 3 40';
    const g = trainingGame(fen);
    expect(board().tree.initialFen).toBe(fen);
    expect(g.replies).toHaveLength(1);
    expect(board().tree.headers).toMatchObject({ White: 'Moi', Result: '*' });
  });
  it('protège les coups joués d’une partie importée', () => {
    const { games } = importPgn('1. e4 e5 (1... c5) *');
    useGameStore.getState().openBoard('import', games[0]!);
    const [, e4] = gameLine(board().tree);
    const c5 = Object.values(board().tree.nodes).find((n) => n.san === 'c5')!;
    expect(canDelete(null, 'import', e4!)).toBe(false);
    expect(canDelete(null, 'import', c5)).toBe(true);
    expect(canDelete(null, 'free', e4!)).toBe(true);
    board().goTo(gameLine(board().tree).at(-1)!.id);
    play('g1f3');
    expect(getNode(board().tree, board().currentId).origin).toBe('user');
  });
});

describe('sauvegarde', () => {
  let stop: () => void;
  beforeEach(async () => {
    vi.stubGlobal('window', new EventTarget());
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    });
    openFree();
    // Rien ne doit rester en attente du test précédent.
    await flushSave();
    await db.games.clear();
    stop = startAutosave();
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
  });

  it('enregistre puis rouvre la partie à la même position', async () => {
    openFree();
    play('e2e4', 'e7e5');
    board().annotate(board().currentId, 3);
    board().previous();
    const { id } = board().session;
    await flushSave();
    openFree();
    await flushSave();
    expect(await db.games.count()).toBe(1);
    expect(await openSavedGame(id)).toBe(true);
    expect(line()).toBe('e2e4');
    expect(gameLine(board().tree).at(-1)!.nags).toEqual([3]);
    play('c7c5');
    await flushSave();
    expect(await db.games.count()).toBe(1);
  });
  it('sauvegarde même pendant une édition continue', async () => {
    play('e2e4');
    const id = board().currentId;
    const typing = setInterval(() => board().comment(id, `${Date.now()}`), 20);
    try {
      await vi.waitFor(async () => expect(await db.games.count()).toBe(1), { timeout: 2000 });
    } finally {
      clearInterval(typing);
    }
  });
  it('récupère au lancement suivant ce que la fermeture a interrompu', async () => {
    play('e2e4');
    const { id } = board().session;
    const put = vi.spyOn(db.games, 'put').mockImplementation((() => new Promise(() => {})) as never);
    window.dispatchEvent(new Event('pagehide'));
    put.mockRestore();
    expect(await db.games.count()).toBe(0);
    stop();
    stop = startAutosave();
    await vi.waitFor(async () => expect((await db.games.get(id))?.currentId).toBe('n1'));
    await vi.waitFor(() => expect(localStorage.getItem('chesscoach.backup')).toBeNull());
  });
  it('n’oublie pas la partie quittée juste après un coup', async () => {
    play('e2e4');
    const { id } = board().session;
    openFree();
    play('d2d4');
    await flushSave();
    await vi.waitFor(async () => expect(await db.games.count()).toBe(2));
    expect(Object.keys((await db.games.get(id))!.tree.nodes)).toHaveLength(2);
  });
  it('ne recrée pas une partie supprimée', async () => {
    play('e2e4');
    const { id } = board().session;
    await flushSave();
    await deleteSavedGame(id);
    await flushSave();
    expect(await db.games.count()).toBe(0);
    expect(await openSavedGame(id)).toBe(false);
  });
  it('enregistre un fichier de plusieurs parties dans l’ordre', async () => {
    const { games } = importPgn('[White "A"]\n\n1. e4 *\n\n[White "B"]\n\n1. d4 *\n');
    await saveImportedGames(games);
    const saved = await db.games.orderBy('updatedAt').reverse().toArray();
    expect(saved.map((g) => g.tree.headers['White'])).toEqual(['A', 'B']);
  });
});

describe('suite du moteur ajoutée en variante', () => {
  const store = () => useBoardStore.getState();
  it('s’ajoute et s’annule en une fois, sans changer la position', () => {
    store().open({ kind: 'import', tree: createTree(), orientation: 'white' });
    store().insertLine('root', ['e2e4', 'e7e5', 'g1f3']);
    expect(hasLine(store().tree, 'root', ['e2e4', 'e7e5', 'g1f3'])).toBe(true);
    expect(store().currentId).toBe('root');
    store().undoEdit();
    expect(Object.keys(store().tree.nodes)).toEqual(['root']);
  });
  it('laisse la partie en ligne principale', () => {
    store().open({ kind: 'bot', tree: createTree(), orientation: 'white' });
    store().insertLine('root', ['d2d4', 'd7d5']);
    const play = (uci: string) =>
      store().insertMove('root', uci, { origin: 'game', follow: false, record: false });
    // Un coup de la partie déjà présent en variante redevient un coup de la partie.
    const same = addMove(store().tree, 'root', 'd2d4', 'game')!.tree;
    expect(gameLine(same).map((n) => n.san)).toEqual(['', 'd4']);
    play('e2e4');
    expect(gameLine(store().tree).map((n) => n.san)).toEqual(['', 'e4']);
    expect(getNode(store().tree, 'root').children.map((id) => getNode(store().tree, id).san)).toEqual(['e4', 'd4']);
  });
});

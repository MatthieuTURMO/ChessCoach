import { create } from 'zustand';
import { db } from '../db/database';
import type { SavedGame } from '../db/database';
import { INITIAL_FEN } from '../domain/chess/position';
import { freezeClock } from '../domain/clock/clock';
import { createTree } from '../domain/tree/tree';
import type { GameTree } from '../domain/tree/types';
import { useBoardStore } from './boardStore';
import { useGameStore } from './gameStore';

const SAVE_DELAY_MS = 400;
const BACKUP_KEY = 'chesscoach.backup';

/** Vrai si la dernière sauvegarde a échoué : stockage plein ou refusé. */
export const useSaveStatus = create<{ failed: boolean }>()(() => ({ failed: false }));

let pending: SavedGame | null = null;
/** Écriture IndexedDB en cours, peut-être interrompue si la page se ferme. */
let writing: SavedGame | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Parties déjà en base : elles sont mises à jour même si on les vide. */
const known = new Set<string>();

function capture(): SavedGame {
  const { session, kind, tree, currentId, orientation } = useBoardStore.getState();
  const { game } = useGameStore.getState();
  const now = Date.now();
  return {
    ...session,
    kind,
    updatedAt: now,
    tree,
    currentId,
    orientation,
    game: game && { ...game, clock: game.clock && freezeClock(game.clock, now) },
  };
}

const isWorthSaving = ({ id, tree, game }: SavedGame) =>
  known.has(id) ||
  game !== null ||
  tree.initialFen !== INITIAL_FEN ||
  Object.keys(tree.nodes).length > 1;

/** Écrit immédiatement ce qui attend d'être sauvegardé. */
export async function flushSave(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  const record = pending;
  pending = null;
  if (!record || !isWorthSaving(record)) return;
  known.add(record.id);
  writing = record;
  try {
    await db.games.put(record);
    if (!pending) localStorage.removeItem(BACKUP_KEY);
    useSaveStatus.setState({ failed: false });
  } catch (error) {
    console.error('Sauvegarde impossible', error);
    useSaveStatus.setState({ failed: true });
  } finally {
    if (writing === record) writing = null;
  }
}

/**
 * IndexedDB est asynchrone : une écriture lancée à la fermeture de la page peut
 * ne jamais aboutir. localStorage, synchrone, garde donc la dernière version.
 */
function backupBeforeClosing() {
  const record = pending ?? writing;
  if (!record || !isWorthSaving(record)) return;
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(record));
  } catch {
    // Trop volumineux : il reste la dernière sauvegarde, vieille de 400 ms au plus.
  }
}

async function recoverBackup(): Promise<void> {
  const backup = localStorage.getItem(BACKUP_KEY);
  if (!backup) return;
  try {
    const record = JSON.parse(backup) as SavedGame;
    await db.transaction('rw', db.games, async () => {
      const saved = await db.games.get(record.id);
      if (!saved || saved.updatedAt < record.updatedAt) await db.games.put(record);
    });
    localStorage.removeItem(BACKUP_KEY);
  } catch (error) {
    console.error('Copie de secours illisible', error);
  }
}

function scheduleSave() {
  const next = capture();
  // Une autre partie vient d'être ouverte : la précédente part telle quelle.
  if (pending && pending.id !== next.id) void flushSave();
  pending = next;
  // Le délai n'est pas relancé : une édition continue est sauvegardée aussi.
  timer ??= setTimeout(() => void flushSave(), SAVE_DELAY_MS);
}

/** Sauvegarde chaque changement de la partie ouverte. Renvoie la fonction d'arrêt. */
export function startAutosave(): () => void {
  void recoverBackup();
  const stops = [
    useBoardStore.subscribe((state, before) => {
      if (
        state.tree !== before.tree ||
        state.currentId !== before.currentId ||
        state.orientation !== before.orientation
      ) {
        scheduleSave();
      }
    }),
    useGameStore.subscribe((state, before) => {
      if (state.game !== before.game) scheduleSave();
    }),
  ];
  const onHide = () => {
    // La pendule a pu avancer depuis le dernier coup.
    if (useGameStore.getState().game?.clock?.running) scheduleSave();
    backupBeforeClosing();
    void flushSave();
  };
  window.addEventListener('pagehide', onHide);
  return () => {
    stops.forEach((stop) => stop());
    window.removeEventListener('pagehide', onHide);
  };
}

export async function openSavedGame(id: string): Promise<boolean> {
  if (useBoardStore.getState().session.id === id) return true;
  await flushSave();
  const record = await db.games.get(id);
  if (!record) return false;
  known.add(id);
  const { kind, tree, currentId, orientation, createdAt, game } = record;
  useBoardStore.getState().open({
    kind, tree, currentId, orientation, session: { id, createdAt },
  });
  useGameStore.getState().resume(game);
  return true;
}

export async function deleteSavedGame(id: string): Promise<void> {
  if (useBoardStore.getState().session.id === id) {
    // La partie ouverte serait aussitôt réenregistrée.
    useGameStore.getState().openBoard('free', createTree());
    await flushSave();
  }
  known.delete(id);
  await db.games.delete(id);
  // Une partie Chess.com reste dans sa liste, avec son rapport.
  if (!id.startsWith('chesscom:')) await db.reports.delete(id);
}

/** Enregistre plusieurs parties importées, la première du fichier en tête de liste. */
export async function saveImportedGames(trees: readonly GameTree[]): Promise<void> {
  const now = Date.now();
  await db.games.bulkPut(
    trees.map((tree, index) => ({
      id: crypto.randomUUID(),
      kind: 'import' as const,
      createdAt: now,
      updatedAt: now - index,
      tree,
      currentId: tree.rootId,
      orientation: 'white' as const,
      game: null,
    })),
  );
}

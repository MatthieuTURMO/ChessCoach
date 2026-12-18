import { create } from 'zustand';
import { OPENINGS } from '../config/openings';
import { db } from '../db/database';
import { buildBook } from '../openings/book';
import type { OpeningBook } from '../openings/book';
import { openingOfPgn } from '../openings/game';
import { parseSheet } from '../openings/sheets';
import type { OpeningSheet } from '../openings/sheets';

const MASTERS_KEY = 'chesscoach.masters';

function storedMasters(): boolean {
  try {
    return localStorage.getItem(MASTERS_KEY) === 'on';
  } catch {
    return false;
  }
}

interface OpeningState {
  /** null tant que la base n'est pas chargée. */
  book: OpeningBook | null;
  sheets: readonly OpeningSheet[];
  /** Statistiques en ligne, désactivées par défaut. */
  masters: boolean;
  setMasters(enabled: boolean): void;
}

export const useOpeningStore = create<OpeningState>()((set) => ({
  book: null,
  sheets: [],
  masters: storedMasters(),
  setMasters(masters) {
    set({ masters });
    try {
      localStorage.setItem(MASTERS_KEY, masters ? 'on' : 'off');
    } catch {
      // Le choix ne vaut alors que pour cette visite.
    }
  },
}));

// Chargés à la demande : environ 450 Ko de texte, inutiles au premier affichage.
const DATA = import.meta.glob<string>('../openings/data/*.tsv', { query: '?raw', import: 'default' });
const IDEAS = import.meta.glob<string>('../openings/ideas/*.md', { query: '?raw', import: 'default' });

/** Rend la main au navigateur entre deux tranches de travail. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

let loading: Promise<OpeningBook> | null = null;

/** Charge la base et les fiches une seule fois. */
export function loadOpenings(): Promise<OpeningBook> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function load(): Promise<OpeningBook> {
  const paths = Object.keys(DATA).sort();
  const ideas = Object.entries(IDEAS);
  const [files, texts] = await Promise.all([
    Promise.all(paths.map((path) => DATA[path]!())),
    Promise.all(ideas.map(([, read]) => read())),
  ]);
  const book = await buildBook(files, pause);
  const sheets = ideas.flatMap(([path], index) => {
    const id = path.split('/').at(-1)!.replace(/\.md$/, '');
    try {
      return [parseSheet(id, texts[index]!)];
    } catch (error) {
      // Une fiche mal écrite ne doit pas priver des autres.
      console.error(error);
      return [];
    }
  });
  useOpeningStore.setState({ book, sheets });
  return book;
}

const CHUNK = 25;
let detecting: Promise<void> | null = null;

/** Reconnaît en arrière-plan l'ouverture des parties Chess.com qui ne l'ont pas encore été. */
export function detectChesscomOpenings(player: string): Promise<void> {
  const run = (detecting ?? Promise.resolve()).then(() => detect(player));
  detecting = run.catch((error: unknown) => console.error('Ouvertures non reconnues', error));
  return detecting;
}

async function detect(player: string): Promise<void> {
  const [games, done] = await Promise.all([
    db.chesscomGames.where('player').equals(player).toArray(),
    db.chesscomOpenings.toCollection().primaryKeys(),
  ]);
  const known = new Set(done);
  const missing = games.map(({ id }) => id).filter((id) => !known.has(id));
  if (missing.length === 0) return;
  const book = await loadOpenings();
  for (let start = 0; start < missing.length; start += CHUNK) {
    const ids = missing.slice(start, start + CHUNK);
    const records = await db.chesscomPgns.bulkGet(ids);
    await db.chesscomOpenings.bulkPut(
      ids.map((id, index) => {
        const pgn = records[index]?.pgn;
        const opening = pgn ? openingOfPgn(book, pgn, OPENINGS.scanPlies) : null;
        return { id, eco: opening?.eco ?? null, name: opening?.name ?? null };
      }),
    );
    await pause();
  }
}

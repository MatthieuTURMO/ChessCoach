import { create } from 'zustand';
import { BOARD_THEMES, PIECE_SETS } from '../config/appearance';
import type { BoardTheme, PieceSet } from '../config/appearance';

const KEY = 'chesscoach.settings';

export type BestMovesCount = 0 | 1 | 2 | 3;

export interface Settings {
  theme: 'dark' | 'light';
  board: BoardTheme;
  pieces: PieceSet;
  coordinates: boolean;
  showBar: boolean;
  bestMoves: BestMovesCount;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  board: 'brown',
  pieces: 'cburnett',
  coordinates: true,
  showBar: true,
  bestMoves: 0,
};

const isBoolean = (value: unknown) => typeof value === 'boolean';
const VALID: Record<keyof Settings, (value: unknown) => boolean> = {
  theme: (value) => value === 'dark' || value === 'light',
  board: (value) => typeof value === 'string' && Object.hasOwn(BOARD_THEMES, value),
  pieces: (value) => typeof value === 'string' && Object.hasOwn(PIECE_SETS, value),
  coordinates: isBoolean,
  showBar: isBoolean,
  bestMoves: (value) => [0, 1, 2, 3].includes(value as number),
};

/** Une valeur absente ou inconnue (thème retiré, texte abîmé) reprend sa valeur par défaut. */
export function parseSettings(text: string | null): Settings {
  let stored: Record<string, unknown> = {};
  try {
    stored = Object(JSON.parse(text ?? '{}')) as Record<string, unknown>;
  } catch {
    // Texte illisible : réglages par défaut.
  }
  const valid = Object.entries(VALID).filter(([key, accepts]) => accepts(stored[key]));
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(valid.map(([key]) => [key, stored[key]])) };
}

function storedSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const useSettingsStore = create<Settings>()(() => storedSettings());

export function updateSettings(change: Partial<Settings>): void {
  useSettingsStore.setState(change);
  try {
    localStorage.setItem(KEY, JSON.stringify(useSettingsStore.getState()));
  } catch {
    // Le choix ne vaut alors que pour cette visite.
  }
}

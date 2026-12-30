import { describe, expect, it } from 'vitest';
import type { SavedGame } from '../src/db/database';
import { NO_HISTORY_FILTERS, filterHistory, savedOutcome } from '../src/db/history';
import type { HistoryFilters } from '../src/db/history';
import { INITIAL_FEN } from '../src/domain/chess/position';
import { playTyped } from '../src/domain/chess/typedMove';
import type { Game } from '../src/domain/game/game';
import { createTree } from '../src/domain/tree/tree';

const DAY = 24 * 3600 * 1000;
const NOW = 1000 * DAY;

function saved(id: string, age: number, headers: Record<string, string>, extra: Partial<SavedGame> = {}): SavedGame {
  const tree = { ...createTree(), headers };
  return {
    id, kind: 'import', createdAt: 0, updatedAt: NOW - age * DAY, tree, currentId: tree.rootId,
    orientation: 'white', game: null, ...extra,
  };
}
const game: Game = {
  mode: 'normal', playerColor: 'black', levelId: 1, clock: null, drawDeclinedPly: null,
  result: { winner: 'white', reason: 'resign' },
};
const games = [
  saved('robot', 2, { White: 'Stockfish 19', Black: 'Moi' }, { kind: 'bot', game }),
  saved('chesscom:1', 1, { White: 'Zoé', Black: 'Exemple', Result: '0-1' }),
  saved('pgn', 40, { White: 'Anderssen', Black: 'Kieseritzky', Event: 'Londres', Result: '1-0' }),
  saved('libre', 0, {}, { kind: 'free' }),
];
const ids = (patch: Partial<HistoryFilters>) =>
  filterHistory(games, { ...NO_HISTORY_FILTERS, ...patch }, 'exemple', NOW).map(({ id }) => id);

describe('historique', () => {
  it('trie par date', () => {
    expect(ids({})).toEqual(['libre', 'chesscom:1', 'robot', 'pgn']);
    expect(ids({ sort: 'oldest' })).toEqual(['pgn', 'robot', 'chesscom:1', 'libre']);
  });

  it('cherche sans accents ni majuscules, sur plusieurs mots', () => {
    expect(ids({ search: 'ZOE' })).toEqual(['chesscom:1']);
    expect(ids({ search: ' londres  ander ' })).toEqual(['pgn']);
    expect(ids({ search: 'personne' })).toEqual([]);
  });

  it('filtre par type, période et résultat', () => {
    expect(ids({ kind: 'import' })).toEqual(['pgn']);
    expect(ids({ kind: 'chesscom' })).toEqual(['chesscom:1']);
    expect(ids({ days: 7 })).toEqual(['libre', 'chesscom:1', 'robot']);
    expect(ids({ outcome: 'win' })).toEqual(['chesscom:1']);
    expect(ids({ outcome: 'loss' })).toEqual(['robot']);
  });

  it('ne donne pas de résultat personnel à la partie d’un autre', () => {
    expect(savedOutcome(games[2]!, 'exemple')).toBeNull();
    expect(savedOutcome(games[1]!, null)).toBeNull();
  });
});

describe('coup saisi au clavier', () => {
  const play = (text: string, fen = INITIAL_FEN) => playTyped(fen, text, 'fr')?.uci;

  it('accepte le français, l’anglais et l’UCI', () => {
    expect(play('Cf3')).toBe('g1f3');
    expect(play(' Nf3 ')).toBe('g1f3');
    expect(play('E2E4')).toBe('e2e4');
    expect(play('e4')).toBe('e2e4');
  });

  it('lit R comme le roi, et comme une tour seulement si le roi ne peut pas y aller', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1';
    expect(play('Rd1', fen)).toBe('e1d1');
    expect(play('Rb1', fen)).toBe('a1b1');
    expect(play('0-0', fen)).toBe('e1g1');
  });

  it('gère la promotion et refuse les coups illégaux', () => {
    expect(play('a8=D', '4k3/P7/8/8/8/8/8/4K3 w - - 0 1')).toBe('a7a8q');
    for (const text of ['', 'e5', 'Rd1', 'bonjour']) expect(play(text)).toBeUndefined();
  });
});

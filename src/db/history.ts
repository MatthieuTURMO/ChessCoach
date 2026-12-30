import { matchesSearch } from '../chesscom/filter';
import type { Outcome } from '../chesscom/types';
import type { Color } from '../domain/chess/position';
import { pgnResult, treeResult } from '../domain/pgn/exportPgn';
import type { SavedGame } from './database';

export type HistoryKind = 'bot' | 'chesscom' | 'import' | 'free';

export interface HistoryFilters {
  /** Texte cherché dans les joueurs et l'événement. */
  search: string;
  kind: HistoryKind | null;
  outcome: Outcome | null;
  /** Nombre de jours depuis la dernière modification, null pour tout. */
  days: number | null;
  sort: 'recent' | 'oldest';
}

export const NO_HISTORY_FILTERS: HistoryFilters = {
  search: '', kind: null, outcome: null, days: null, sort: 'recent',
};

export const historyKind = ({ id, kind }: Pick<SavedGame, 'id' | 'kind'>): HistoryKind =>
  id.startsWith('chesscom:') ? 'chesscom' : kind;

export const savedResult = ({ game, tree }: Pick<SavedGame, 'game' | 'tree'>): string =>
  game?.result ? pgnResult(game.result) : treeResult(tree);

/** Camp de l'utilisateur : contre le robot, ou d'après son pseudo Chess.com. */
function userSide({ game, tree }: SavedGame, username: string | null): Color | null {
  if (game) return game.playerColor;
  const name = username?.toLowerCase();
  if (!name) return null;
  if (tree.headers['White']?.toLowerCase() === name) return 'white';
  return tree.headers['Black']?.toLowerCase() === name ? 'black' : null;
}

/** null si la partie n'est pas finie ou si l'utilisateur n'y joue pas. */
export function savedOutcome(saved: SavedGame, username: string | null): Outcome | null {
  const side = userSide(saved, username);
  const result = savedResult(saved);
  if (!side || result === '*') return null;
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (side === 'white') ? 'win' : 'loss';
}

export function filterHistory(
  games: readonly SavedGame[],
  { search, kind, outcome, days, sort }: HistoryFilters,
  username: string | null,
  now: number,
): SavedGame[] {
  return games
    .filter((saved) => {
      const { White, Black, Event } = saved.tree.headers;
      return (
        (days === null || saved.updatedAt >= now - days * 24 * 3600 * 1000) &&
        (!kind || historyKind(saved) === kind) &&
        matchesSearch(`${White ?? ''} ${Black ?? ''} ${Event ?? ''}`, search) &&
        (!outcome || savedOutcome(saved, username) === outcome)
      );
    })
    .sort((a, b) => (sort === 'recent' ? b.updatedAt - a.updatedAt : a.updatedAt - b.updatedAt));
}

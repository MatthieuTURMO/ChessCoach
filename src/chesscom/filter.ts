import type { Color } from '../domain/chess/position';
import type { ChesscomGame, Outcome, TimeClass } from './types';

export interface GameFilters {
  /** Nombre de jours, null pour tout. */
  days: number | null;
  timeClass: TimeClass | null;
  color: Color | null;
  outcome: Outcome | null;
  /** Texte cherché dans l'ouverture, son code ECO ou l'adversaire. */
  search: string;
  sort: 'recent' | 'oldest' | 'opponent' | 'accuracy';
}

export const NO_FILTERS: GameFilters = {
  days: null, timeClass: null, color: null, outcome: null, search: '', sort: 'recent',
};

export const opponentOf = (game: ChesscomGame) => (game.color === 'white' ? game.black : game.white);
export const playerOf = (game: ChesscomGame) => (game.color === 'white' ? game.white : game.black);

const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Tous les mots cherchés sont dans le texte, sans tenir compte des accents ni des majuscules. */
export function matchesSearch(text: string, search: string): boolean {
  const folded = fold(text);
  return fold(search).split(/\s+/).every((word) => folded.includes(word));
}

export function filterGames(
  games: readonly ChesscomGame[],
  filters: GameFilters,
  accuracyOf: (game: ChesscomGame) => number | null,
  now: number,
): ChesscomGame[] {
  const { days, timeClass, color, outcome, sort } = filters;
  const kept = games.filter((game) => {
    if (days !== null && game.endTime < now - days * 24 * 3600 * 1000) return false;
    if (timeClass && game.timeClass !== timeClass) return false;
    if (color && game.color !== color) return false;
    if (outcome && game.outcome !== outcome) return false;
    return matchesSearch(
      `${game.opening ?? ''} ${game.eco ?? ''} ${opponentOf(game).username}`,
      filters.search,
    );
  });
  const recent = (a: ChesscomGame, b: ChesscomGame) => b.endTime - a.endTime;
  switch (sort) {
    case 'recent':
      return kept.sort(recent);
    case 'oldest':
      return kept.sort((a, b) => recent(b, a));
    case 'opponent':
      return kept.sort(
        (a, b) => (opponentOf(b).rating ?? 0) - (opponentOf(a).rating ?? 0) || recent(a, b),
      );
    case 'accuracy':
      // Les parties à revoir d'abord ; celles sans analyse à la fin.
      return kept.sort((a, b) => (accuracyOf(a) ?? 101) - (accuracyOf(b) ?? 101) || recent(a, b));
  }
}

/** Les `size` parties les plus récentes de `games` qui restent à analyser, quel que soit le tri. */
export function nextToAnalyze(
  games: readonly ChesscomGame[],
  size: number,
  isHandled: (id: string) => boolean,
): ChesscomGame[] {
  return games
    .filter(({ id }) => !isHandled(id))
    .sort((a, b) => b.endTime - a.endTime)
    .slice(0, size);
}

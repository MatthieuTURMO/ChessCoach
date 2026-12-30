import type { Outcome, TimeClass } from '../chesscom/types';
import { PROGRESS } from '../config/progress';
import type { Color } from '../domain/chess/position';
import type { TimeControl } from '../domain/clock/clock';
import type { Theme } from '../explain/types';
import { isSerious } from '../report/report';
import type { GameReport, MoveReport } from '../report/report';

export type Pace = TimeClass | 'untimed';

/** Partie analysée, vue par l'utilisateur. */
export interface AnalyzedGame {
  id: string;
  playedAt: number;
  color: Color;
  outcome: Outcome;
  pace: Pace;
  /** Nom d'origine, en anglais ; null si l'ouverture n'est pas reconnue. */
  opening: string | null;
  report: GameReport;
}

/** Cadence d'une partie contre le robot, avec les limites de Chess.com. */
export function paceOf(control: TimeControl | null): Pace {
  if (!control) return 'untimed';
  const { bulletBelowMs, blitzBelowMs, moves } = PROGRESS.pace;
  const total = control.initialMs + moves * control.incrementMs;
  return total < bulletBelowMs ? 'bullet' : total < blitzBelowMs ? 'blitz' : 'rapid';
}

const ownMoves = ({ report, color }: AnalyzedGame) =>
  report.moves.filter((move) => move.color === color);

function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export interface AccuracyPoint {
  /** Premier jour de la semaine ou du mois. */
  start: number;
  accuracy: number;
  games: number;
}

export interface AccuracyHistory {
  unit: 'week' | 'month';
  /** Moyenne de toutes les parties ; null si aucune n'a de précision. */
  average: number | null;
  points: AccuracyPoint[];
}

function periodStart(time: number, unit: AccuracyHistory['unit']): number {
  const date = new Date(time);
  const day = unit === 'month' ? 1 : date.getDate() - ((date.getDay() + 6) % 7);
  return new Date(date.getFullYear(), date.getMonth(), day).getTime();
}

/** Précision moyenne par semaine, ou par mois si l'historique est long. */
export function accuracyHistory(games: readonly AnalyzedGame[]): AccuracyHistory {
  const rated = games.flatMap(({ playedAt, report, color }) => {
    const { accuracy } = report[color];
    return accuracy === null ? [] : [{ playedAt, accuracy }];
  });
  if (rated.length === 0) return { unit: 'week', average: null, points: [] };
  const times = rated.map(({ playedAt }) => playedAt);
  const span = Math.max(...times) - Math.min(...times);
  const unit = span > PROGRESS.maxWeeks * 7 * 24 * 3600 * 1000 ? 'month' : 'week';
  const points = [...groupBy(rated, (game) => periodStart(game.playedAt, unit))]
    .map(([start, group]) => ({
      start,
      accuracy: mean(group.map(({ accuracy }) => accuracy)),
      games: group.length,
    }))
    .sort((a, b) => a.start - b.start);
  return { unit, average: mean(rated.map(({ accuracy }) => accuracy)), points };
}

/** `unclear` : aucune raison simple n'a été trouvée. */
export type ErrorTheme = Theme | 'unclear';

/**
 * Le temps n'explique pas une faute, il en donne le contexte : il ne sert de
 * thème que si rien d'autre n'est ressorti de l'analyse.
 */
function themeOf({ motif, theme, time }: MoveReport): ErrorTheme {
  if (theme && motif && motif !== 'unclear') return theme;
  return time?.rushed || time?.trouble ? 'time' : 'unclear';
}

/** Erreurs et gaffes par thème, du plus fréquent au plus rare. */
export function errorThemes(games: readonly AnalyzedGame[]): { theme: ErrorTheme; count: number }[] {
  const errors = games.flatMap(ownMoves).filter((move) => isSerious(move.kind));
  return [...groupBy(errors, themeOf)]
    .map(([theme, moves]) => ({ theme, count: moves.length }))
    .sort((a, b) => b.count - a.count);
}

export interface OpeningStats {
  /** Famille, en anglais : « Sicilian Defense ». */
  name: string;
  color: Color;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Points marqués, de 0 à 100 : une nulle compte pour moitié. */
  score: number;
}

/** Ouvertures les plus jouées, séparées par couleur : ce ne sont pas les mêmes plans. */
export function openingStats(games: readonly AnalyzedGame[]): OpeningStats[] {
  const known = games.flatMap((game) =>
    game.opening === null ? [] : [{ ...game, name: game.opening.split(':')[0]! }],
  );
  return [...groupBy(known, ({ name, color }) => `${color}|${name}`).values()]
    .map((group) => {
      const count = (outcome: Outcome) => group.filter((game) => game.outcome === outcome).length;
      const [wins, draws, losses] = [count('win'), count('draw'), count('loss')];
      const { name, color } = group[0]!;
      return {
        name, color, games: group.length, wins, draws, losses,
        score: (100 * (wins + draws / 2)) / group.length,
      };
    })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))
    .slice(0, PROGRESS.openings);
}

export type Habit =
  | 'hanging' | 'tactic' | 'material' | 'missedMaterial' | 'mateAllowed' | 'mateMissed'
  | 'kingSafety' | 'rushed' | 'trouble';

function habitsOf({ motif, tactic, time }: MoveReport): Habit[] {
  const habits: Habit[] = [];
  if (motif === 'materialLost') {
    if (tactic === 'hanging' || tactic === 'pinnedDefender') habits.push('hanging');
    else habits.push(tactic ? 'tactic' : 'material');
  }
  if (motif === 'materialWon') habits.push('missedMaterial');
  if (motif === 'mateAllowed' || motif === 'mateMissed') habits.push(motif);
  if (motif === 'losesCastling' || motif === 'kingShield') habits.push('kingSafety');
  if (time?.rushed) habits.push('rushed');
  if (time?.trouble) habits.push('trouble');
  return habits;
}

export interface RecurringError {
  habit: Habit;
  pace: Pace;
  errors: number;
  /** Parties touchées, et parties analysées dans cette cadence. */
  games: number;
  total: number;
}

/** Fautes sérieuses de même nature qui reviennent dans une cadence, la plus fréquente d'abord. */
export function recurringErrors(games: readonly AnalyzedGame[]): RecurringError[] {
  const { minGames, minShare, max } = PROGRESS.recurring;
  return [...groupBy(games, ({ pace }) => pace)]
    .flatMap(([pace, group]) => {
      const found = group.flatMap((game) =>
        ownMoves(game)
          .filter((move) => isSerious(move.kind))
          .flatMap((move) => habitsOf(move).map((habit) => ({ habit, id: game.id }))),
      );
      return [...groupBy(found, ({ habit }) => habit)].map(([habit, errors]) => ({
        habit,
        pace,
        errors: errors.length,
        games: new Set(errors.map(({ id }) => id)).size,
        total: group.length,
      }));
    })
    .filter((error) => error.games >= minGames && error.games / error.total >= minShare)
    .sort((a, b) => b.games / b.total - a.games / a.total || b.errors - a.errors)
    .slice(0, max);
}

/** Gaffe à rejouer : `index` est celui du coup dans la partie jouée. */
export interface Blunder {
  gameId: string;
  index: number;
  playedAt: number;
  /** Explication enregistrée avec le rapport. */
  text?: string;
}

export const blundersOf = (games: readonly AnalyzedGame[]): Blunder[] =>
  games.flatMap(({ id, playedAt, color, report }) =>
    report.moves.flatMap((move, index) =>
      move.color === color && move.kind === 'blunder'
        ? [{ gameId: id, index, playedAt, text: move.text }]
        : [],
    ),
  );

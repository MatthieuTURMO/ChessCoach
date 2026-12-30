import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { t } from '../../i18n';
import {
  accuracyHistory, blundersOf, errorThemes, openingStats, recurringErrors,
} from '../../progress/progress';
import type { AnalyzedGame } from '../../progress/progress';
import { useChesscomStore } from '../../stores/chesscomStore';
import { loadAnalyzedGames, prepareProgress } from '../../stores/progressStore';
import { Button } from '../components/Button';
import { AccuracyChart } from '../panels/AccuracyChart';
import { ExercisePanel } from '../panels/ExercisePanel';
import { openingName, useOpeningBook } from '../useOpening';

export function ProgressScreen() {
  const player = useChesscomStore((s) => s.username)?.toLowerCase() ?? null;
  const book = useOpeningBook();
  const [training, setTraining] = useState(false);
  useEffect(() => {
    prepareProgress(player).catch((error: unknown) => console.error('Progression incomplète', error));
  }, [player]);
  const games = useLiveQuery(
    () =>
      loadAnalyzedGames(player, book).catch((error: unknown) => {
        console.error('Progression illisible', error);
        return 'failed' as const;
      }),
    [player, book],
  );

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:py-6">
      <h2 className="text-lg font-semibold">{t(training ? 'exercises' : 'progress')}</h2>
      {games === 'failed' ? (
        <p role="alert" className="text-sm text-danger">{t('progressFailed')}</p>
      ) : games?.length === 0 ? (
        <p className="rounded-xl border border-line bg-panel p-5 text-sm">{t('progressEmpty')}</p>
      ) : (
        games &&
        (training ? (
          <ExercisePanel blunders={blundersOf(games)} onClose={() => setTraining(false)} />
        ) : (
          <Dashboard games={games} onTrain={() => setTraining(true)} />
        ))
      )}
    </main>
  );
}

function Dashboard({ games, onTrain }: { games: readonly AnalyzedGame[]; onTrain(): void }) {
  const { history, themes, recurring, openings, blunders } = useMemo(
    () => ({
      history: accuracyHistory(games),
      themes: errorThemes(games),
      recurring: recurringErrors(games),
      openings: openingStats(games),
      blunders: blundersOf(games).length,
    }),
    [games],
  );
  const mostErrors = themes[0]?.count ?? 1;

  return (
    <>
      <p data-testid="progress-summary" className="text-sm">
        {t('progressSummary', {
          count: games.length,
          accuracy: history.average === null ? '–' : `${Math.round(history.average)} %`,
        })}
      </p>
      <div className="grid items-start gap-4 text-sm lg:grid-cols-2">
        <Card title={t(history.unit === 'month' ? 'accuracyMonth' : 'accuracyWeek')}>
          <AccuracyChart history={history} />
        </Card>

        <Card title={t('exercises')}>
          <p className="mb-3 text-muted">{t(blunders > 0 ? 'exercisesHint' : 'exercisesNone')}</p>
          {blunders > 0 && (
            <Button variant="primary" onClick={onTrain}>{t('exercisesStart', { count: blunders })}</Button>
          )}
        </Card>

        <Card title={t('recurringErrors')}>
          {recurring.length === 0 && <p className="text-muted">{t('recurringNone')}</p>}
          <ul data-testid="recurring" className="space-y-2">
            {recurring.map(({ habit, pace, errors, games: touched, total }) => (
              <li key={`${pace}|${habit}`}>
                <p className="font-medium">{t(`pace_${pace}`)}, {t(`habit_${habit}`)}.</p>
                <p className="text-muted">{t('recurringCount', { errors, games: touched, total })}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={t('errorThemes')}>
          {themes.length === 0 ? (
            <p className="text-muted">{t('errorThemesNone')}</p>
          ) : (
            <>
              <ul data-testid="themes" className="space-y-2">
                {themes.map(({ theme, count }) => (
                  <li key={theme} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-2">
                    <span>{t(`theme_${theme}`)}</span>
                    <span aria-hidden className="h-3">
                      <span
                        className="block h-full rounded-r bg-accent"
                        style={{ width: `${(100 * count) / mostErrors}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
              {themes.some(({ theme }) => theme === 'time') && (
                <p className="mt-3 text-xs text-muted">{t('errorThemesHint')}</p>
              )}
            </>
          )}
        </Card>

        <Card title={t('openingsPlayed')} className="lg:col-span-2">
          {openings.length === 0 ? (
            <p className="text-muted">{t('openingsNone')}</p>
          ) : (
            <>
              <table data-testid="openings" className="w-full tabular-nums">
                <thead>
                  <tr className="text-muted">
                    <th className="text-left font-medium">{t('opening')}</th>
                    <th className="pl-3 text-right font-medium">{t('games')}</th>
                    <th className="pl-3 text-right font-medium whitespace-nowrap">
                      <abbr title={t('openingRecordTitle')} className="no-underline">{t('openingRecord')}</abbr>
                    </th>
                    <th className="pl-3 text-right font-medium">{t('openingScore')}</th>
                  </tr>
                </thead>
                <tbody>
                  {openings.map(({ name, color, games: count, wins, draws, losses, score }) => (
                    <tr key={`${color}|${name}`} className="border-t border-line">
                      <th className="py-1.5 text-left font-normal">
                        {openingName(name)}
                        <span className="block text-xs text-muted">{t(color)}</span>
                      </th>
                      <td className="text-right">{count}</td>
                      <td className="text-right whitespace-nowrap">{wins} / {draws} / {losses}</td>
                      <td className="text-right">{Math.round(score)} %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted">{t('openingScoreHint')}</p>
            </>
          )}
        </Card>
      </div>
    </>
  );
}

function Card({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-panel p-5 ${className}`}>
      <h3 className="mb-3 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

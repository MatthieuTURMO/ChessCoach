import { nextToAnalyze } from '../../chesscom/filter';
import type { ChesscomGame } from '../../chesscom/types';
import { CHESSCOM } from '../../config/chesscom';
import { t } from '../../i18n';
import { chesscomTree } from '../../stores/chesscomStore';
import { batchProgress, useReportStore } from '../../stores/reportStore';
import { Button } from '../components/Button';

interface Props {
  /** Parties retenues par les filtres. */
  games: readonly ChesscomGame[];
  isAnalyzed(id: string): boolean;
}

/** Analyse des dernières parties en une fois, avec l'avancement de tout le lot. */
export function BatchAnalysis({ games, isAnalyzed }: Props) {
  const { jobs, batch, enqueueBatch, cancelBatch } = useReportStore();
  const progress = batchProgress({ jobs, batch });
  const active = progress !== null && progress.finished < progress.total;
  const next = nextToAnalyze(
    games,
    CHESSCOM.batchSize,
    (id) => isAnalyzed(id) || jobs.some((job) => job.id === id),
  );

  if (!active && !progress && next.length === 0) return null;
  return (
    <section
      data-testid="batch"
      aria-label={t('analysis')}
      className="space-y-2 rounded-xl border border-line bg-panel p-4 text-sm"
    >
      {active ? (
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="font-medium tabular-nums">{t('batchProgress', { ...progress })}</span>
          <progress
            aria-label={t('analyzing')}
            value={progress.ratio}
            max={1}
            className="h-2 min-w-32 flex-1 accent-accent"
          />
          <Button onClick={cancelBatch}>{t('batchCancel')}</Button>
        </div>
      ) : (
        <>
          {progress && (
            <p role="status">
              {t('batchDone', { count: progress.finished - progress.failed })}{' '}
              {progress.failed > 0 && t('batchFailed', { count: progress.failed })}
            </p>
          )}
          {next.length > 0 && (
            <Button
              variant="primary"
              onClick={() => enqueueBatch(next.map(({ id }) => ({ id, load: () => chesscomTree(id) })))}
            >
              {t('batchAnalyze', { count: next.length })}
            </Button>
          )}
        </>
      )}
      {(active || next.length > 0) && <p className="text-xs text-muted">{t('batchHint')}</p>}
    </section>
  );
}

import type { GameTree } from '../../domain/tree/types';
import { t } from '../../i18n';
import { useReportStore } from '../../stores/reportStore';
import { Button } from '../components/Button';

interface Props {
  id: string;
  load(): Promise<GameTree>;
  className?: string;
}

/** Lance l'analyse complète d'une partie et montre son avancement. */
export function AnalyzeButton({ id, load, className = '' }: Props) {
  const job = useReportStore((s) => s.jobs.find((j) => j.id === id));
  const { enqueue, cancel } = useReportStore.getState();

  if (!job || job.status === 'failed') {
    return (
      <div className={className}>
        {job && <p role="alert" className="mb-1 text-xs text-danger">{t('analysisError')}</p>}
        <Button className="w-full" onClick={() => enqueue(id, load)}>
          {t(job ? 'retry' : 'analyzeGame')}
        </Button>
      </div>
    );
  }
  const percent = job.total ? Math.round((100 * job.done) / job.total) : 0;
  return (
    <div className={`flex items-center gap-2 text-sm ${className}`}>
      {job.status === 'queued' ? (
        <span className="flex-1 text-muted">{t('analysisQueued')}</span>
      ) : (
        <>
          <progress
            aria-label={t('analyzing')}
            value={job.done}
            max={job.total || 1}
            className="h-2 min-w-12 flex-1 accent-accent"
          />
          <span className="w-10 text-right tabular-nums">{percent} %</span>
        </>
      )}
      <Button className="py-1" onClick={() => cancel(id)}>{t('cancel')}</Button>
    </div>
  );
}

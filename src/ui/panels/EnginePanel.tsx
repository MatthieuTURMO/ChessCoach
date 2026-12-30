import { useMemo } from 'react';
import { formatScore, playLine } from '../../analysis/evaluation';
import type { PositionEval } from '../../analysis/evaluation';
import { localizeSan } from '../../domain/chess/san';
import { locale, t } from '../../i18n';
import { useAnalysisStore } from '../../stores/analysisStore';
import { updateSettings, useSettingsStore } from '../../stores/settingsStore';
import type { BestMovesCount } from '../../stores/settingsStore';
import { Button } from '../components/Button';

const COUNTS: readonly BestMovesCount[] = [0, 1, 2, 3];
const PV_LENGTH = 8;

interface Props {
  fen: string;
  evaluation: PositionEval | null;
}

/** Réglages de l'analyse et meilleures lignes, affichées seulement à la demande. */
export function EnginePanel({ fen, evaluation }: Props) {
  const { failed, retry } = useAnalysisStore();
  const { showBar, bestMoves } = useSettingsStore();
  const lines = useMemo(
    () =>
      (evaluation?.lines ?? []).slice(0, bestMoves).map(({ score, pv }) => ({
        score: formatScore(score, fen),
        sans: playLine(fen, pv, PV_LENGTH).map((move) => localizeSan(move.san, locale)),
      })),
    [evaluation, bestMoves, fen],
  );

  return (
    <section aria-label={t('analysis')} className="space-y-2 border-b border-line p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={showBar}
            onChange={(e) => updateSettings({ showBar: e.target.checked })}
            className="size-4 accent-accent"
          />
          {t('evalBar')}
        </label>
        <span className="text-xs text-muted">
          {evaluation && evaluation.depth > 0 && t('depth', { depth: evaluation.depth })}
        </span>
      </div>
      <label className="flex items-center justify-between gap-2">
        {t('bestMoves')}
        <select
          value={bestMoves}
          onChange={(e) => updateSettings({ bestMoves: Number(e.target.value) as BestMovesCount })}
          className="rounded-md bg-raised px-2 py-1"
        >
          {COUNTS.map((count) => (
            <option key={count} value={count}>
              {count === 0 ? t('hidden') : count}
            </option>
          ))}
        </select>
      </label>
      {failed && (
        <p role="alert" className="flex items-center justify-between text-danger">
          {t('analysisError')}
          <Button onClick={retry}>{t('retry')}</Button>
        </p>
      )}
      {bestMoves > 0 && (
        <ol data-testid="engine-lines" className="space-y-1">
          {lines.map(({ score, sans }, rank) => (
            <li key={rank} className="flex gap-2">
              <span className="w-11 shrink-0 text-right font-semibold tabular-nums">{score}</span>
              <span className="truncate">
                <strong>{sans[0]}</strong> <span className="text-muted">{sans.slice(1).join(' ')}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

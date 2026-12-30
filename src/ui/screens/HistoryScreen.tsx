import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { HISTORY } from '../../config/history';
import { db } from '../../db/database';
import { NO_HISTORY_FILTERS, filterHistory } from '../../db/history';
import type { HistoryFilters } from '../../db/history';
import { t } from '../../i18n';
import { useChesscomStore } from '../../stores/chesscomStore';
import { flushSave } from '../../stores/library';
import { Button } from '../components/Button';
import { Select } from '../components/Select';
import { SavedGameRow } from '../panels/SavedGameRow';

export function HistoryScreen({ onOpenBoard }: { onOpenBoard(): void }) {
  // shortcut: toutes les parties sont lues en mémoire, à paginer en base au-delà de quelques milliers.
  const games = useLiveQuery(() => db.games.toArray(), []);
  const username = useChesscomStore((s) => s.username);
  const [filters, setFilters] = useState(NO_HISTORY_FILTERS);
  const [limit, setLimit] = useState<number>(HISTORY.pageSize);
  useEffect(() => void flushSave(), []);
  const shown = useMemo(
    () => filterHistory(games ?? [], filters, username, Date.now()),
    [games, filters, username],
  );
  const change = (patch: Partial<HistoryFilters>) => {
    setFilters({ ...filters, ...patch });
    setLimit(HISTORY.pageSize);
  };

  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:py-6">
      <h2 className="text-lg font-semibold">{t('history')}</h2>
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
        <label className="block">
          <span className="mb-1 block text-xs text-muted">{t('historySearch')}</span>
          <input
            type="search"
            value={filters.search}
            onChange={(e) => change({ search: e.target.value })}
            className="w-full rounded-md border border-line bg-page px-2 py-1.5"
          />
        </label>
        <Select
          label={t('historyKind')}
          value={filters.kind ?? ''}
          onChange={(v) => change({ kind: (v || null) as HistoryFilters['kind'] })}
        >
          <option value="">{t('filterAll')}</option>
          {(['bot', 'chesscom', 'import', 'free'] as const).map((kind) => (
            <option key={kind} value={kind}>{t(`history_${kind}`)}</option>
          ))}
        </Select>
        <Select
          label={t('filterOutcome')}
          value={filters.outcome ?? ''}
          onChange={(v) => change({ outcome: (v || null) as HistoryFilters['outcome'] })}
        >
          <option value="">{t('filterAll')}</option>
          {(['win', 'loss', 'draw'] as const).map((value) => (
            <option key={value} value={value}>{t(`outcome_${value}`)}</option>
          ))}
        </Select>
        <Select
          label={t('filterPeriod')}
          value={String(filters.days ?? '')}
          onChange={(v) => change({ days: v ? Number(v) : null })}
        >
          <option value="">{t('filterAllPeriod')}</option>
          {[7, 30, 90, 365].map((days) => (
            <option key={days} value={days}>{t('filterDays', { count: days })}</option>
          ))}
        </Select>
        <Select
          label={t('sort')}
          value={filters.sort}
          onChange={(v) => change({ sort: v as HistoryFilters['sort'] })}
        >
          {(['recent', 'oldest'] as const).map((value) => (
            <option key={value} value={value}>{t(`sort_${value}`)}</option>
          ))}
        </Select>
      </div>
      <p role="status" className="text-sm text-muted">
        {games && t('chesscomCount', { shown: shown.length, count: games.length })}
      </p>
      <ul
        data-testid="history"
        className="divide-y divide-line rounded-xl border border-line bg-panel px-4 empty:hidden"
      >
        {shown.slice(0, limit).map((saved) => (
          <SavedGameRow key={saved.id} saved={saved} onOpenBoard={onOpenBoard} />
        ))}
      </ul>
      {shown.length > limit && (
        <Button onClick={() => setLimit(limit + HISTORY.pageSize)}>{t('showMore')}</Button>
      )}
    </main>
  );
}

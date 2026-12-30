import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { NO_FILTERS, filterGames, opponentOf } from '../../chesscom/filter';
import type { GameFilters } from '../../chesscom/filter';
import type { ChesscomGame } from '../../chesscom/types';
import { CHESSCOM } from '../../config/chesscom';
import { db } from '../../db/database';
import { locale, t } from '../../i18n';
import { chesscomTree, openChesscomGame, useChesscomStore } from '../../stores/chesscomStore';
import { detectChesscomOpenings } from '../../stores/openingStore';
import { Button } from '../components/Button';
import { formatTimeControl } from '../format';
import { openingName } from '../useOpening';
import { AnalyzeButton } from '../panels/AnalyzeButton';
import { BatchAnalysis } from '../panels/BatchAnalysis';

const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
const OUTCOME_STYLES = { win: 'text-accent', loss: 'text-danger', draw: 'text-muted' } as const;

function monthName(month: string): string {
  const [year, number] = month.split('/').map(Number) as [number, number];
  return monthFormat.format(new Date(year, number - 1, 1));
}

export function ChesscomScreen({ onOpenBoard }: { onOpenBoard(): void }) {
  const username = useChesscomStore((s) => s.username);
  return (
    <main className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:py-6">
      <h2 className="text-lg font-semibold">{t('chesscomGames')}</h2>
      {username ? (
        <GameLibrary key={username} username={username} onOpenBoard={onOpenBoard} />
      ) : (
        <UsernameForm />
      )}
    </main>
  );
}

function UsernameForm() {
  const { setUsername, problem } = useChesscomStore();
  const [name, setName] = useState('');
  return (
    <form
      className="max-w-md space-y-3 rounded-xl border border-line bg-panel p-5 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setUsername(name);
      }}
    >
      <label className="block">
        <span className="mb-1.5 block font-medium">{t('chesscomUsername')}</span>
        <input
          value={name}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-md border border-line bg-page p-2"
        />
      </label>
      <p className="text-muted">{t('chesscomPrivacy')}</p>
      {problem && <p role="alert" className="text-danger">{t(`chesscom_${problem}`)}</p>}
      <Button type="submit" variant="primary" disabled={!name.trim()}>
        {t('chesscomFetch')}
      </Button>
    </form>
  );
}

function useLibrary(player: string) {
  const stored = useLiveQuery(
    () => db.chesscomGames.where('player').equals(player).toArray(),
    [player],
  );
  const openings = useLiveQuery(
    async () => new Map((await db.chesscomOpenings.toArray()).map((record) => [record.id, record])),
    [],
  );
  const count = stored?.length ?? 0;
  useEffect(() => {
    if (count > 0) void detectChesscomOpenings(player);
  }, [player, count]);
  /** Le nom donné par Chess.com sert tant que l'ouverture n'est pas reconnue. */
  const games = useMemo(
    () =>
      stored?.map((game) => {
        const found = openings?.get(game.id);
        return found?.name ? { ...game, eco: found.eco, opening: openingName(found.name) } : game;
      }),
    [stored, openings],
  );
  const months = useLiveQuery(async () => {
    const [archive, loaded] = await Promise.all([
      db.chesscomPlayers.get(player),
      db.chesscomMonths.where('player').equals(player).toArray(),
    ]);
    return {
      left: (archive?.months.length ?? 0) - loaded.length,
      ignored: loaded.reduce((sum, m) => sum + m.ignored, 0),
    };
  }, [player]);
  const accuracies = useLiveQuery(async () => {
    const result = new Map<string, Record<'white' | 'black', number | null>>();
    await db.reports.each(({ id, white, black }) => {
      result.set(id, { white: white.accuracy, black: black.accuracy });
    });
    return result;
  }, []);
  return { games, months, accuracies };
}

function GameLibrary({ username, onOpenBoard }: { username: string; onOpenBoard(): void }) {
  const { busy, month, problem, sync, loadOlder, cancel, forgetUsername } = useChesscomStore();
  const { games, months, accuracies } = useLibrary(username.toLowerCase());
  const [filters, setFilters] = useState<GameFilters>(NO_FILTERS);
  const [limit, setLimit] = useState<number>(CHESSCOM.pageSize);
  const [openFailed, setOpenFailed] = useState(false);
  const shown = useMemo(
    () =>
      filterGames(
        games ?? [],
        filters,
        (game) => accuracies?.get(game.id)?.[game.color] ?? null,
        Date.now(),
      ),
    [games, filters, accuracies],
  );
  const open = async (game: ChesscomGame) => {
    try {
      await openChesscomGame(game);
      onOpenBoard();
    } catch (error) {
      console.error(error);
      setOpenFailed(true);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="mr-auto">
          <strong>{username}</strong>{' '}
          <button type="button" onClick={forgetUsername} className="text-variation underline">
            {t('chesscomChange')}
          </button>
        </span>
        {busy ? (
          <>
            <span role="status" className="text-muted">
              {month ? t('chesscomLoading', { month: monthName(month) }) : t('chesscomConnecting')}
            </span>
            <Button onClick={cancel}>{t('cancel')}</Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => void sync()}>{t('chesscomSync')}</Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="text-sm text-danger">{t(`chesscom_${problem}`)}</p>
      )}
      {openFailed && (
        <p role="alert" className="text-sm text-danger">{t('chesscomUnreadable')}</p>
      )}
      <LinkFinder busy={busy} onFound={(game) => void open(game)} />
      <Filters
        filters={filters}
        onChange={(patch) => {
          setFilters({ ...filters, ...patch });
          setLimit(CHESSCOM.pageSize);
        }}
      />

      {accuracies && <BatchAnalysis games={shown} isAnalyzed={(id) => accuracies.has(id)} />}

      <p className="text-sm text-muted">
        {games && t('chesscomCount', { shown: shown.length, count: games.length })}
        {months && months.ignored > 0 && ` ${t('chesscomIgnored', { count: months.ignored })}`}
      </p>
      <ul
        data-testid="chesscom-games"
        className="divide-y divide-line rounded-xl border border-line bg-panel empty:hidden"
      >
        {shown.slice(0, limit).map((game) => (
          <GameRow
            key={game.key}
            game={game}
            accuracy={accuracies?.get(game.id)?.[game.color] ?? null}
            onOpen={() => void open(game)}
          />
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {shown.length > limit && (
          <Button onClick={() => setLimit(limit + CHESSCOM.pageSize)}>{t('showMore')}</Button>
        )}
        {months && months.left > 0 && (
          <Button disabled={busy} onClick={() => void loadOlder()}>
            {t('chesscomOlder', { count: months.left })}
          </Button>
        )}
      </div>
    </>
  );
}

function LinkFinder({ busy, onFound }: { busy: boolean; onFound(game: ChesscomGame): void }) {
  const findLink = useChesscomStore((s) => s.findLink);
  const [link, setLink] = useState('');
  return (
    <details className="rounded-lg border border-line bg-panel px-4 py-2 text-sm">
      <summary className="cursor-pointer font-medium">{t('chesscomLink')}</summary>
      <form
        className="mt-2 flex flex-wrap gap-2 pb-1"
        onSubmit={async (e) => {
          e.preventDefault();
          const game = await findLink(link);
          if (game) onFound(game);
        }}
      >
        <input
          aria-label={t('chesscomLinkField')}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://www.chess.com/game/live/…"
          className="min-w-48 flex-1 rounded-md border border-line bg-page p-2"
        />
        <Button type="submit" disabled={busy || !link.trim()}>{t('chesscomFind')}</Button>
        <p className="w-full text-xs text-muted">{t('chesscomLinkHint')}</p>
      </form>
    </details>
  );
}

interface FilterProps {
  filters: GameFilters;
  onChange(patch: Partial<GameFilters>): void;
}

function Filters({ filters, onChange }: FilterProps) {
  return (
    <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
      <Select
        label={t('filterPeriod')}
        value={String(filters.days ?? '')}
        onChange={(v) => onChange({ days: v ? Number(v) : null })}
      >
        <option value="">{t('filterAllPeriod')}</option>
        {[7, 30, 90, 365].map((days) => (
          <option key={days} value={days}>{t('filterDays', { count: days })}</option>
        ))}
      </Select>
      <Select
        label={t('filterTime')}
        value={filters.timeClass ?? ''}
        onChange={(v) => onChange({ timeClass: (v || null) as GameFilters['timeClass'] })}
      >
        <option value="">{t('filterAll')}</option>
        {(['bullet', 'blitz', 'rapid', 'daily'] as const).map((value) => (
          <option key={value} value={value}>{t(value)}</option>
        ))}
      </Select>
      <Select
        label={t('color')}
        value={filters.color ?? ''}
        onChange={(v) => onChange({ color: (v || null) as GameFilters['color'] })}
      >
        <option value="">{t('filterAll')}</option>
        <option value="white">{t('white')}</option>
        <option value="black">{t('black')}</option>
      </Select>
      <Select
        label={t('filterOutcome')}
        value={filters.outcome ?? ''}
        onChange={(v) => onChange({ outcome: (v || null) as GameFilters['outcome'] })}
      >
        <option value="">{t('filterAll')}</option>
        {(['win', 'loss', 'draw'] as const).map((value) => (
          <option key={value} value={value}>{t(`outcome_${value}`)}</option>
        ))}
      </Select>
      <label className="block">
        <span className="mb-1 block text-xs text-muted">{t('filterSearch')}</span>
        <input
          type="search"
          value={filters.search}
          onChange={(e) => onChange({ search: e.target.value })}
          className="w-full rounded-md border border-line bg-page px-2 py-1.5"
        />
      </label>
      <Select
        label={t('sort')}
        value={filters.sort}
        onChange={(v) => onChange({ sort: v as GameFilters['sort'] })}
      >
        {(['recent', 'oldest', 'opponent', 'accuracy'] as const).map((value) => (
          <option key={value} value={value}>{t(`sort_${value}`)}</option>
        ))}
      </Select>
    </div>
  );
}

interface SelectProps {
  label: string;
  value: string;
  onChange(value: string): void;
  children: ReactNode;
}

function Select({ label, value, onChange, children }: SelectProps) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md bg-raised px-2 py-2"
      >
        {children}
      </select>
    </label>
  );
}

interface RowProps {
  game: ChesscomGame;
  /** null si la partie n'est pas analysée. */
  accuracy: number | null;
  onOpen(): void;
}

function GameRow({ game, accuracy, onOpen }: RowProps) {
  const opponent = opponentOf(game);
  const details = [
    dateFormat.format(game.endTime),
    `${t(game.timeClass)} ${formatTimeControl(game.timeControl)}`,
    [game.eco, game.opening].filter(Boolean).join(' '),
  ];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm">
      <button
        type="button"
        onClick={onOpen}
        className="group min-w-0 flex-1 basis-64 text-left"
      >
        <span className="flex items-center gap-2">
          <span
            role="img"
            aria-label={t(game.color)}
            className={`size-3 shrink-0 rounded-full border border-muted ${
              game.color === 'white' ? 'bg-white' : 'bg-black'
            }`}
          />
          <span className="truncate font-medium group-hover:underline">
            {opponent.username} {opponent.rating !== null && `(${opponent.rating})`}
          </span>
          <span className={`font-semibold ${OUTCOME_STYLES[game.outcome]}`}>
            {t(`outcome_${game.outcome}`)}
          </span>
        </span>
        <span className="block truncate text-xs text-muted">
          {details.filter(Boolean).join(' · ')}
        </span>
      </button>
      {accuracy === null ? (
        <AnalyzeButton id={game.id} load={() => chesscomTree(game.id)} className="w-48" />
      ) : (
        <span className="w-48 sm:text-right">
          {t('myAccuracy')} <strong className="tabular-nums">{Math.round(accuracy)} %</strong>
        </span>
      )}
    </li>
  );
}

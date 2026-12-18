import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../../db/database';
import type { SavedGame } from '../../db/database';
import { pgnResult, treeResult } from '../../domain/pgn/exportPgn';
import { gameLine } from '../../domain/tree/tree';
import { locale, t } from '../../i18n';
import { deleteSavedGame, flushSave, openSavedGame } from '../../stores/library';
import { Button } from '../components/Button';

const PAGE = 8;
const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

function describe({ kind, tree, game, updatedAt }: SavedGame) {
  const { White, Black } = tree.headers;
  const result = game?.result ? pgnResult(game.result) : treeResult(tree);
  const moves = Math.ceil((gameLine(tree).length - 1) / 2);
  return {
    title: White || Black ? `${White ?? '?'} – ${Black ?? '?'}` : t(kind === 'import' ? 'importPgn' : 'freeBoard'),
    details: [dateFormat.format(updatedAt), t('moveCount', { count: moves }), result === '*' ? '' : result]
      .filter(Boolean)
      .join(' · '),
  };
}

export function SavedGames({ onOpenBoard }: { onOpenBoard(): void }) {
  const [limit, setLimit] = useState(PAGE);
  const [confirming, setConfirming] = useState<string | null>(null);
  // Une de plus que la page, pour savoir s'il en reste.
  const games = useLiveQuery(
    () => db.games.orderBy('updatedAt').reverse().limit(limit + 1).toArray(),
    [limit],
  );
  useEffect(() => void flushSave(), []);

  if (!games || games.length === 0) return null;

  const open = async (id: string) => {
    if (await openSavedGame(id)) onOpenBoard();
  };

  return (
    <section className="rounded-xl border border-line bg-panel p-5">
      <h2 className="mb-2 font-semibold">{t('savedGames')}</h2>
      <ul data-testid="saved-games" className="divide-y divide-line">
        {games.slice(0, limit).map((saved, index) => {
          const { title, details } = describe(saved);
          return (
            <li key={saved.id} className="flex items-center gap-2 py-2">
              <div className="mr-auto min-w-0">
                <p className="truncate text-sm font-medium">{title}</p>
                <p className="text-xs text-muted">{details}</p>
              </div>
              <Button variant={index === 0 ? 'primary' : 'plain'} onClick={() => void open(saved.id)}>
                {t(index === 0 ? 'resume' : 'open')}
              </Button>
              <Button
                variant={confirming === saved.id ? 'danger' : 'plain'}
                aria-label={`${t(confirming === saved.id ? 'confirmDelete' : 'delete')} : ${title}`}
                onClick={() => {
                  if (confirming === saved.id) void deleteSavedGame(saved.id);
                  else setConfirming(saved.id);
                }}
                onBlur={() => setConfirming(null)}
              >
                {confirming === saved.id ? t('confirmDelete') : '✕'}
              </Button>
            </li>
          );
        })}
      </ul>
      {games.length > limit && (
        <Button onClick={() => setLimit(limit + PAGE)} className="mt-2 w-full">
          {t('showMore')}
        </Button>
      )}
    </section>
  );
}

import { useState } from 'react';
import type { SavedGame } from '../../db/database';
import { savedResult } from '../../db/history';
import { gameLine } from '../../domain/tree/tree';
import { locale, t } from '../../i18n';
import { deleteSavedGame, openSavedGame } from '../../stores/library';
import { Button } from '../components/Button';

const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

function describe(saved: SavedGame) {
  const { kind, tree, updatedAt } = saved;
  const { White, Black } = tree.headers;
  const result = savedResult(saved);
  const moves = Math.ceil((gameLine(tree).length - 1) / 2);
  return {
    title: White || Black ? `${White ?? '?'} – ${Black ?? '?'}` : t(kind === 'import' ? 'importPgn' : 'freeBoard'),
    details: [dateFormat.format(updatedAt), t('moveCount', { count: moves }), result === '*' ? '' : result]
      .filter(Boolean)
      .join(' · '),
  };
}

interface Props {
  saved: SavedGame;
  /** Bouton « Reprendre », mis en avant. */
  resume?: boolean;
  onOpenBoard(): void;
}

export function SavedGameRow({ saved, resume = false, onOpenBoard }: Props) {
  const [confirming, setConfirming] = useState(false);
  const { title, details } = describe(saved);
  const openLabel = t(resume ? 'resume' : 'open');
  return (
    <li className="flex items-center gap-2 py-2">
      <div className="mr-auto min-w-0">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="text-xs text-muted">{details}</p>
      </div>
      <Button
        variant={resume ? 'primary' : 'plain'}
        aria-label={`${openLabel} : ${title}`}
        onClick={async () => {
          if (await openSavedGame(saved.id)) onOpenBoard();
        }}
      >
        {openLabel}
      </Button>
      <Button
        variant={confirming ? 'danger' : 'plain'}
        aria-label={`${t(confirming ? 'confirmDelete' : 'delete')} : ${title}`}
        onClick={() => {
          if (confirming) void deleteSavedGame(saved.id);
          else setConfirming(true);
        }}
        onBlur={() => setConfirming(false)}
      >
        {confirming ? t('confirmDelete') : '✕'}
      </Button>
    </li>
  );
}

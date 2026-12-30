import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { HISTORY } from '../../config/history';
import { db } from '../../db/database';
import { t } from '../../i18n';
import { flushSave } from '../../stores/library';
import { Button } from '../components/Button';
import { SavedGameRow } from './SavedGameRow';

interface Props {
  onOpenBoard(): void;
  onOpenHistory(): void;
}

/** Dernières parties, sur l'accueil. */
export function SavedGames({ onOpenBoard, onOpenHistory }: Props) {
  const games = useLiveQuery(
    () => db.games.orderBy('updatedAt').reverse().limit(HISTORY.homeSize).toArray(),
    [],
  );
  useEffect(() => void flushSave(), []);

  if (!games || games.length === 0) return null;

  return (
    <section className="rounded-xl border border-line bg-panel p-5">
      <h2 className="mb-2 font-semibold">{t('savedGames')}</h2>
      <ul data-testid="saved-games" className="divide-y divide-line">
        {games.map((saved, index) => (
          <SavedGameRow key={saved.id} saved={saved} resume={index === 0} onOpenBoard={onOpenBoard} />
        ))}
      </ul>
      <Button onClick={onOpenHistory} className="mt-2 w-full">{t('historyOpen')}</Button>
    </section>
  );
}

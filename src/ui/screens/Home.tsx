import { createTree } from '../../domain/tree/tree';
import { t } from '../../i18n';
import { useGameStore } from '../../stores/gameStore';
import { Button } from '../components/Button';
import { NewGameForm } from '../components/NewGameForm';
import { ImportPanel } from '../panels/ImportPanel';
import { SavedGames } from '../panels/SavedGames';

interface Props {
  onOpenBoard(): void;
  onOpenSetup(): void;
  onOpenChesscom(): void;
  onOpenHistory(): void;
  onOpenProgress(): void;
}

export function Home({ onOpenBoard, onOpenSetup, onOpenChesscom, onOpenHistory, onOpenProgress }: Props) {
  const start = useGameStore((s) => s.start);
  const openBoard = useGameStore((s) => s.openBoard);

  return (
    <main className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-5 p-4 sm:py-8 lg:grid-cols-2">
      <section className="rounded-xl border border-line bg-panel p-5">
        <h2 className="text-lg font-semibold">{t('newGame')}</h2>
        <p className="mb-5 text-sm text-muted">{t('newGameHint')}</p>
        <NewGameForm
          onStart={(setup) => {
            start(setup);
            onOpenBoard();
          }}
        />
      </section>

      <div className="space-y-5">
        <section className="rounded-xl border border-line bg-panel p-5">
          <h2 className="font-semibold">{t('chesscomGames')}</h2>
          <p className="mb-3 text-sm text-muted">{t('chesscomHint')}</p>
          <Button onClick={onOpenChesscom}>{t('chesscomOpen')}</Button>
        </section>
        <section className="rounded-xl border border-line bg-panel p-5">
          <h2 className="font-semibold">{t('progress')}</h2>
          <p className="mb-3 text-sm text-muted">{t('progressHint')}</p>
          <Button onClick={onOpenProgress}>{t('progressOpen')}</Button>
        </section>
        <SavedGames onOpenBoard={onOpenBoard} onOpenHistory={onOpenHistory} />
        <section className="rounded-xl border border-line bg-panel p-5">
          <h2 className="font-semibold">{t('freeBoard')}</h2>
          <p className="mb-3 text-sm text-muted">{t('freeBoardHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                openBoard('free', createTree());
                onOpenBoard();
              }}
            >
              {t('freeBoard')}
            </Button>
            <Button onClick={onOpenSetup}>{t('setupBoard')}</Button>
          </div>
        </section>
        <ImportPanel onOpenBoard={onOpenBoard} />
      </div>
    </main>
  );
}
